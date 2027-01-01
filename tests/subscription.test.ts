import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as flush } from "node:timers/promises";
import { followMatch, type Snapshot } from "../src/watch.ts";

const room = { roomId: crypto.randomUUID(), matchId: crypto.randomUUID(), roomName: "テスト卓", title: "潮風" };
const data = { ...room, players: [], live: false, low: false, gameRound: 1, version: 2 };

test("観戦の更新と解除", async (t) => {
  let poll: () => void;
  let socket: Socket;
  let reconnect: () => void;
  let scheduled = 0;
  let response: () => Promise<Response> = async () => Response.json(data);
  class Socket {
    onclose?: () => void;
    onmessage?: (event: { data: string }) => void;
    closed = false;
    constructor() {
      socket = this;
    }
    close() {
      this.closed = true;
    }
    changed() {
      this.onmessage?.({ data: "changed" });
    }
  }
  const browser = Object.assign(new EventTarget(), {
    setInterval(fn: () => void, ms: number) {
      assert.equal(ms, 30000);
      poll = fn;
      return 1;
    },
    clearInterval() {},
    setTimeout(fn: () => void, ms: number) {
      assert.equal(ms, 5000);
      scheduled++;
      reconnect = fn;
      return 2;
    },
    clearTimeout,
  });
  const stubs = {
    window: browser,
    document: new EventTarget(),
    navigator: { onLine: true },
    WebSocket: Socket,
    fetch: () => response(),
  };
  for (const [key, value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const values: (Snapshot | null)[] = [];
  let done = false;
  const stop = followMatch(
    room,
    (value) => values.push(value),
    () => {
      done = true;
    },
  );
  t.after(stop);
  await flush();
  assert.equal(values.at(-1)?.match.version, 2);
  response = async () => Response.json({ ...data, version: 1 });
  socket.changed();
  await flush();
  assert.equal(values.length, 1);
  response = async () => Response.json({ ...data, version: 3 });
  socket.changed();
  await flush();
  assert.equal(values.at(-1)?.match.version, 3);
  browser.dispatchEvent(new Event("offline"));
  assert.equal(values.at(-1), null);
  browser.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(values.at(-1)?.match.version, 3);
  // WebSocket の再接続に失敗しても進行中の GET は完了できる。
  const slow = Promise.withResolvers<Response>();
  let requests = 0;
  response = () => {
    requests++;
    return slow.promise;
  };
  socket.onclose?.();
  assert.equal(values.at(-1), null);
  reconnect();
  socket.onclose?.();
  assert.equal(requests, 1);
  response = async () => Response.json({ ...data, version: 4 });
  slow.resolve(Response.json({ ...data, version: 4 }));
  await flush();
  assert.equal(values.at(-1)?.match.version, 4);
  reconnect();
  response = async () => new Response(null, { status: 410 });
  poll();
  await flush();
  assert.ok(done);
  assert.ok(socket.closed);
  const late = Promise.withResolvers<Response>();
  response = () => late.promise;
  const finish = followMatch(
    room,
    () => assert.fail("解除済みの応答"),
    () => assert.fail("解除済みの終了通知"),
  );
  finish();
  late.resolve(Response.json(data));
  await flush();

  const nextMatchId = crypto.randomUUID();
  let followed = "";
  const published = {
    ...data,
    players: [{ displayName: "A", points: 0, ready: true }],
    endedAt: Math.floor(Date.now() / 1000),
    nextMatchId,
  };
  response = async () => Response.json(published);
  const cancel = followMatch(
    room,
    (value) => values.push(value),
    () => assert.fail("同じ作品の再戦"),
    (next) => {
      followed = next.matchId;
    },
  );
  t.after(cancel);
  await flush();
  assert.equal(followed, "");
  assert.ok(socket.closed);
  assert.equal(values.at(-1)?.match.endedAt, published.endedAt);
  let elapsed = 59999;
  t.mock.method(Date, "now", () => published.endedAt * 1000 + elapsed);
  reconnect();
  await flush();
  assert.equal(followed, "");
  elapsed = 60000;
  const beforeFailure = scheduled;
  response = async () => {
    throw new TypeError("通信エラー");
  };
  reconnect();
  await flush();
  assert.equal(values.at(-1), null);
  assert.equal(scheduled, beforeFailure + 1);
  response = async () => new Response(null, { status: 503 });
  reconnect();
  await flush();
  assert.equal(scheduled, beforeFailure + 2);
  response = async () => Response.json(published);
  reconnect();
  await flush();
  assert.equal(followed, nextMatchId);
  assert.equal(scheduled, beforeFailure + 2);

  for (const status of [401, 403, 404, 410]) {
    response = async () => Response.json(published);
    let ended = false;
    const unsubscribe = followMatch(
      room,
      () => {},
      () => {
        ended = true;
      },
    );
    t.after(unsubscribe);
    await flush();
    const beforeEnd = scheduled;
    response = async () => new Response(null, { status });
    reconnect();
    await flush();
    assert.ok(ended);
    assert.equal(scheduled, beforeEnd);
  }

  for (const action of ["offline", "cancel"]) {
    response = async () => Response.json(published);
    const unsubscribe = followMatch(
      room,
      () => {},
      () => assert.fail("終了通知"),
    );
    t.after(unsubscribe);
    await flush();
    const beforeAbort = scheduled;
    const inFlight = Promise.withResolvers<Response>();
    response = () => inFlight.promise;
    reconnect();
    if (action === "offline") browser.dispatchEvent(new Event("offline"));
    else unsubscribe();
    inFlight.reject(new TypeError("通信エラー"));
    await flush();
    assert.equal(scheduled, beforeAbort);
    unsubscribe();
  }
});
