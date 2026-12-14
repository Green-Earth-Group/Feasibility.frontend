/**
 * Live status updates over one WebSocket (port of the backend's static/js/realtime.js; FET-80, server: src/realtime).
 *
 * A page follows a topic and is told when it changed; it then fetches the new state from the REST endpoint it already
 * used. The socket never carries the state itself.
 *
 *   const stop = subscribe(`project:${id}`, (why) => refetch(), { onState: (state) => ... }); // 'live' | 'down' | 'off'
 *
 * - The handler runs on 'changed' for the topic, on 'resync', and every time the socket (re)connects.
 * - onState: 'live' while open and the topic accepted, 'down' while it reconnects, 'off' when refused for good.
 * - One socket per page, shared by every subscriber. Reconnects after 1, 2, 5, 10, then every 30 seconds, and treats a
 *   socket silent for three heartbeats as dead. Browser-only.
 */

export type RealtimeState = "live" | "down" | "off";
export type RealtimeWhy = "connected" | "changed" | "resync";
export type Handler = (why: RealtimeWhy) => void;
export interface SubscribeOptions {
  onState?: (state: RealtimeState) => void;
}

export const RETRY_MS = [1000, 2000, 5000, 10000, 30000];
export const SILENT_MS = 80000; // the server pings every 25 s by default
const FINAL_CODES = new Set([4401, 4403, 4429, 4503, 1008]);
const OPEN = 1;

type SocketCtor = new (url: string) => WebSocket;

export interface RealtimeOptions {
  /** The WebSocket constructor (default: the browser's). */
  WebSocket?: SocketCtor;
  /** The socket URL (default: ws(s)://{location.host}/ws). */
  url?: () => string;
}

interface Entry {
  handler: Handler;
  onState?: (state: RealtimeState) => void;
}

/** A client with its own socket. The module's subscribe() uses one shared client per page. */
export function createRealtime(opts: RealtimeOptions = {}) {
  const subs = new Map<string, Set<Entry>>();
  const accepted = new Set<string>();
  let ws: WebSocket | null = null;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let silentTimer: ReturnType<typeof setTimeout> | undefined;
  let finalState: RealtimeState | null = null;

  const Ctor = (): SocketCtor | undefined => opts.WebSocket ?? (typeof WebSocket === "undefined" ? undefined : WebSocket);
  const url = () => (opts.url ? opts.url() : (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");

  function each(topic: string, fn: (s: Entry) => void) {
    (subs.get(topic) || []).forEach((s) => {
      try {
        fn(s);
      } catch (e) {
        console.warn("Realtime handler failed:", e);
      }
    });
  }
  const setState = (topic: string, state: RealtimeState) => each(topic, (s) => s.onState && s.onState(state));
  const setAll = (state: RealtimeState) => subs.forEach((_, topic) => setState(topic, state));
  const fire = (topic: string, why: RealtimeWhy) => each(topic, (s) => s.handler(why));

  function send(obj: object) {
    if (ws && ws.readyState === OPEN) ws.send(JSON.stringify(obj));
  }

  function armSilence() {
    clearTimeout(silentTimer);
    silentTimer = setTimeout(() => {
      if (ws) ws.close();
    }, SILENT_MS);
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    if (finalState || !subs.size) return;
    const wait = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)];
    attempt += 1;
    retryTimer = setTimeout(connect, wait);
  }

  function connect() {
    if (finalState || ws || !subs.size) return;
    let socket: WebSocket;
    try {
      socket = new (Ctor() as SocketCtor)(url());
    } catch {
      scheduleRetry();
      return;
    }
    ws = socket;

    socket.onopen = () => {
      attempt = 0;
      armSilence();
      subs.forEach((_, topic) => send({ op: "subscribe", topic }));
    };

    socket.onmessage = (event: MessageEvent) => {
      armSilence();
      let msg: { op?: unknown; topic?: string } | null;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.op !== "string") return;
      const topic = msg.topic ?? "";
      if (msg.op === "subscribed" && subs.has(topic)) {
        accepted.add(topic);
        setState(topic, "live");
        fire(topic, "connected"); // catch up on anything missed while not following
      } else if (msg.op === "refused" && subs.has(topic)) {
        accepted.delete(topic);
        setState(topic, "off");
      } else if (msg.op === "changed" && accepted.has(topic)) {
        fire(topic, "changed");
      } else if (msg.op === "resync") {
        accepted.forEach((t) => fire(t, "resync"));
      }
    };

    socket.onclose = (event: CloseEvent) => {
      clearTimeout(silentTimer);
      if (ws === socket) ws = null;
      accepted.clear();
      if (FINAL_CODES.has(event.code)) {
        finalState = "off";
        setAll("off");
        return;
      }
      setAll("down");
      scheduleRetry();
    };
  }

  function subscribe(topic: string, handler: Handler, options?: SubscribeOptions): () => void {
    if (typeof topic !== "string" || typeof handler !== "function") throw new TypeError("Realtime.subscribe(topic, handler)");
    const entry: Entry = { handler, onState: options?.onState };
    if (!finalState && !Ctor()) finalState = "off";
    if (!subs.has(topic)) subs.set(topic, new Set());
    subs.get(topic)!.add(entry);
    if (finalState) {
      entry.onState?.("off");
    } else if (ws && ws.readyState === OPEN) {
      if (accepted.has(topic)) entry.onState?.("live");
      else send({ op: "subscribe", topic });
    } else {
      entry.onState?.("down");
      connect();
    }
    return function unsubscribe() {
      const set = subs.get(topic);
      if (!set) return;
      set.delete(entry);
      if (!set.size) {
        subs.delete(topic);
        accepted.delete(topic);
        send({ op: "unsubscribe", topic });
        if (!subs.size && ws) ws.close(1000);
      }
    };
  }

  return { subscribe };
}

let shared: ReturnType<typeof createRealtime> | null = null;

/** Follow a topic on the page's shared socket; returns unsubscribe. */
export function subscribe(topic: string, handler: Handler, options?: SubscribeOptions): () => void {
  if (!shared) shared = createRealtime();
  return shared.subscribe(topic, handler, options);
}
