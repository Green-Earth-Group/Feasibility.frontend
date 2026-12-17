/**
 * Live status updates over the backend's one WebSocket, GET /ws (FET-80; server: src/realtime, and the classic pages'
 * static/js/realtime.js, which this follows rule for rule).
 *
 * A page follows a topic (`project:<id>`, or the signed-in account's own `inbox:<id>` for the bell, FET-86) and is told
 * when it changed; it then fetches the new state from the REST
 * endpoint it already uses. The socket never carries the state itself: no status, no names, no figures
 * (GDPR Art. 5(1)(c)), and whatever the page shows still passes the REST endpoint's sign-in and ownership checks
 * (ISO/IEC 27001:2022 A.8.3). The server checks the Origin and the sign-in cookie before it accepts the socket (A.8.20,
 * A.8.5), so the socket is always same-origin: it goes to this host's /ws, which the app hands to the API.
 *
 * - The handler runs on "changed" for the topic, on "resync" (signals may have been missed), and each time the topic
 *   is accepted on a fresh socket, since nothing sent while it was down is replayed.
 * - onState says whether to rely on the socket: "live" while open and the topic accepted, "down" while it reconnects,
 *   "off" when the server refused it for good (signed out, no access, too many sockets, live updates switched off, or
 *   no WebSocket in this browser). On "down" and "off" the page polls as before.
 * - One socket per page, shared by every subscriber. It reconnects after 1, 2, 5, 10, then every 30 seconds, and treats
 *   a socket silent for three heartbeats as dead.
 */

export type LiveState = "live" | "down" | "off";
export type LiveReason = "connected" | "changed" | "resync";
type Entry = { handler: (why: LiveReason) => void; onState?: (state: LiveState) => void };

const RETRY_MS = [1000, 2000, 5000, 10000, 30000];
const SILENT_MS = 80_000; // the server pings every 25 s by default
// The server's "don't retry" close codes (src/realtime/endpoint.py), and 1008 (policy).
const FINAL_CODES = new Set([4401, 4403, 4429, 4503, 1008]);
const TOPIC = /^(?:project|inbox):[0-9a-f]{24}$/;

export type SocketFactory = (url: string) => WebSocket;

/** One page's socket and its subscribers. Exported for tests; pages use `subscribe` below. */
export class Realtime {
  private subs = new Map<string, Set<Entry>>();
  private accepted = new Set<string>();
  private ws: WebSocket | null = null;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private silentTimer: ReturnType<typeof setTimeout> | undefined;
  private final = false;

  constructor(
    private readonly open: SocketFactory | null = typeof WebSocket === "undefined" ? null : (url) => new WebSocket(url),
    private readonly where: () => { protocol: string; host: string } = () => window.location,
  ) {}

  subscribe(topic: string, handler: Entry["handler"], onState?: Entry["onState"]): () => void {
    if (!TOPIC.test(topic)) throw new TypeError("Realtime.subscribe: not a topic this page may follow");
    const entry: Entry = { handler, onState };
    if (!this.final && !this.open) this.final = true;
    if (!this.subs.has(topic)) this.subs.set(topic, new Set());
    this.subs.get(topic)!.add(entry);
    if (this.final) {
      onState?.("off");
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (this.accepted.has(topic)) onState?.("live");
      else this.send({ op: "subscribe", topic });
    } else {
      onState?.("down");
      this.connect();
    }
    return () => {
      const set = this.subs.get(topic);
      if (!set) return;
      set.delete(entry);
      if (set.size) return;
      this.subs.delete(topic);
      this.accepted.delete(topic);
      this.send({ op: "unsubscribe", topic });
      if (!this.subs.size) {
        clearTimeout(this.retryTimer);
        this.ws?.close(1000);
      }
    };
  }

  private each(topic: string, fn: (e: Entry) => void) {
    for (const e of this.subs.get(topic) ?? []) {
      try {
        fn(e);
      } catch {
        // one page part failing must not stop the others hearing about the change
      }
    }
  }

  private setAll(state: LiveState) {
    for (const topic of this.subs.keys()) this.each(topic, (e) => e.onState?.(state));
  }

  private send(msg: object) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private armSilence() {
    clearTimeout(this.silentTimer);
    this.silentTimer = setTimeout(() => this.ws?.close(), SILENT_MS);
  }

  private scheduleRetry() {
    clearTimeout(this.retryTimer);
    if (this.final || !this.subs.size) return;
    const wait = RETRY_MS[Math.min(this.attempt, RETRY_MS.length - 1)];
    this.attempt += 1;
    this.retryTimer = setTimeout(() => this.connect(), wait);
  }

  private connect() {
    if (this.final || this.ws || !this.subs.size || !this.open) return;
    const { protocol, host } = this.where();
    let socket: WebSocket;
    try {
      socket = this.open(`${protocol === "https:" ? "wss:" : "ws:"}//${host}/ws`);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      this.attempt = 0;
      this.armSilence();
      for (const topic of this.subs.keys()) this.send({ op: "subscribe", topic });
    };

    socket.onmessage = (event: MessageEvent) => {
      this.armSilence();
      let msg: unknown;
      try {
        msg = typeof event.data === "string" ? JSON.parse(event.data) : null;
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const { op, topic } = msg as { op?: unknown; topic?: unknown };
      if (typeof op !== "string") return;
      const known = typeof topic === "string" && this.subs.has(topic);
      if (op === "subscribed" && known) {
        this.accepted.add(topic as string);
        this.each(topic as string, (e) => e.onState?.("live"));
        this.each(topic as string, (e) => e.handler("connected")); // catch up on anything missed
      } else if (op === "refused" && known) {
        this.accepted.delete(topic as string);
        this.each(topic as string, (e) => e.onState?.("off"));
      } else if (op === "changed" && typeof topic === "string" && this.accepted.has(topic)) {
        this.each(topic, (e) => e.handler("changed"));
      } else if (op === "resync") {
        for (const t of this.accepted) this.each(t, (e) => e.handler("resync"));
      }
    };

    socket.onclose = (event: CloseEvent) => {
      clearTimeout(this.silentTimer);
      if (this.ws === socket) this.ws = null;
      this.accepted.clear();
      if (FINAL_CODES.has(event.code)) {
        this.final = true;
        this.setAll("off");
        return;
      }
      if (!this.subs.size) return;
      this.setAll("down");
      this.scheduleRetry();
    };
  }
}

let shared: Realtime | null = null;

/** Follow a topic on the page's shared socket. Returns the function that stops following it. */
export function subscribe(topic: string, handler: Entry["handler"], onState?: Entry["onState"]): () => void {
  shared ??= new Realtime();
  return shared.subscribe(topic, handler, onState);
}
