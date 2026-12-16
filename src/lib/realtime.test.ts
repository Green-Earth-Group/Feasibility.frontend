/**
 * The live-updates socket client (FET-80; ISO/IEC 27001:2022 A.8.20, A.8.5): same-origin only, a topic it may not
 * follow never sent, the server's "don't retry" codes respected, and nothing but "this changed" read from the socket.
 */
import { Realtime } from "./realtime";

const TOPIC = "project:6b12c0609434c670b1286937";

class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  sent: unknown[] = [];
  closedWith: number | undefined;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(public url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code = 1005) {
    this.closedWith = code;
    this.readyState = 3;
    this.onclose?.({ code });
  }
  opened() {
    this.readyState = 1;
    this.onopen?.();
  }
  hear(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

function setup(protocol = "https:") {
  const sockets: FakeSocket[] = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  const rt = new Realtime(
    (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s as unknown as WebSocket;
    },
    () => ({ protocol, host: "app.example" }),
  );
  return { rt, sockets };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Realtime", () => {
  it("opens this host's /ws, follows the topic and runs the handler on accept and on each change", () => {
    const { rt, sockets } = setup();
    const handler = vi.fn();
    const states: string[] = [];
    rt.subscribe(TOPIC, handler, (s) => states.push(s));
    expect(sockets[0].url).toBe("wss://app.example/ws");
    sockets[0].opened();
    expect(sockets[0].sent).toEqual([{ op: "subscribe", topic: TOPIC }]);
    sockets[0].hear({ op: "subscribed", topic: TOPIC });
    sockets[0].hear({ op: "changed", topic: TOPIC });
    sockets[0].hear({ op: "resync" });
    expect(handler.mock.calls.map((c) => c[0])).toEqual(["connected", "changed", "resync"]);
    expect(states).toEqual(["down", "live"]);
  });

  it("uses ws: on a plain-http page", () => {
    const { rt, sockets } = setup("http:");
    rt.subscribe(TOPIC, () => {});
    expect(sockets[0].url).toBe("ws://app.example/ws");
  });

  it("refuses a topic of another shape before anything is sent", () => {
    const { rt, sockets } = setup();
    expect(() => rt.subscribe("project:../../admin", () => {})).toThrow(TypeError);
    expect(() => rt.subscribe("order:abcdefghijklmnop", () => {})).toThrow(TypeError);
    expect(sockets).toHaveLength(0);
  });

  it("ignores changes for topics it was not accepted on, and junk frames", () => {
    const { rt, sockets } = setup();
    const handler = vi.fn();
    rt.subscribe(TOPIC, handler);
    sockets[0].opened();
    sockets[0].hear({ op: "changed", topic: TOPIC });
    sockets[0].onmessage?.({ data: "not json" });
    sockets[0].hear({ op: "changed", topic: "project:000000000000000000000000" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("says off when the topic is refused", () => {
    const { rt, sockets } = setup();
    const states: string[] = [];
    rt.subscribe(TOPIC, () => {}, (s) => states.push(s));
    sockets[0].opened();
    sockets[0].hear({ op: "refused", topic: TOPIC });
    expect(states.at(-1)).toBe("off");
  });

  it("reconnects after a dropped socket, and catches up once accepted again", () => {
    const { rt, sockets } = setup();
    const handler = vi.fn();
    const states: string[] = [];
    rt.subscribe(TOPIC, handler, (s) => states.push(s));
    sockets[0].opened();
    sockets[0].hear({ op: "subscribed", topic: TOPIC });
    sockets[0].close(1006);
    expect(states.at(-1)).toBe("down");
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    sockets[1].opened();
    sockets[1].hear({ op: "subscribed", topic: TOPIC });
    expect(handler.mock.calls.map((c) => c[0])).toEqual(["connected", "connected"]);
  });

  it.each([4401, 4403, 4429, 4503, 1008])("stops for good on close code %i", (code) => {
    const { rt, sockets } = setup();
    const states: string[] = [];
    rt.subscribe(TOPIC, () => {}, (s) => states.push(s));
    sockets[0].close(code);
    vi.advanceTimersByTime(120_000);
    expect(sockets).toHaveLength(1);
    expect(states.at(-1)).toBe("off");
  });

  it("drops a socket silent for three heartbeats", () => {
    const { rt, sockets } = setup();
    rt.subscribe(TOPIC, () => {});
    sockets[0].opened();
    vi.advanceTimersByTime(80_000);
    expect(sockets[0].closedWith).toBeDefined();
  });

  it("unsubscribes and closes the socket when the page stops following", () => {
    const { rt, sockets } = setup();
    const stop = rt.subscribe(TOPIC, () => {});
    sockets[0].opened();
    stop();
    expect(sockets[0].sent.at(-1)).toEqual({ op: "unsubscribe", topic: TOPIC });
    expect(sockets[0].closedWith).toBe(1000);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
  });

  it("says off at once without WebSocket support", () => {
    const rt = new Realtime(null);
    const states: string[] = [];
    rt.subscribe(TOPIC, () => {}, (s) => states.push(s));
    expect(states).toEqual(["off"]);
  });
});
