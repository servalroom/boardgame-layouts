import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { listenForWatchRequests } from "../src/venue.ts";
import type { Room } from "../src/watch.ts";

test("会場は現在の対戦だけを受け取り、古い通知・手動操作後の応答・切断前の通知を無視する", async (t) => {
  const room = { roomId: crypto.randomUUID(), matchId: crypto.randomUUID(), roomName: "卓", title: "潮風" };
  const next = { ...room, matchId: crypto.randomUUID() };
  const sockets: Socket[] = [];
  class Socket {
    onmessage?: (event: { data: string }) => void;
    onclose?: () => void;
    constructor(url: string) {
      assert.equal(url, "wss://game.servalroom.com/api/v1/layouts/venue/events");
      sockets.push(this);
    }
    notify(value: unknown) {
      this.onmessage?.({ data: JSON.stringify(value) });
    }
    close() {
      this.onclose?.();
    }
  }
  const waiting: ((response: Response) => void)[] = [];
  let retry: (() => void) | undefined;
  const browser = Object.assign(new EventTarget(), {
    setTimeout(fn: () => void) {
      retry = fn;
      return 1;
    },
    clearTimeout() {
      retry = undefined;
    },
  });
  const stubs = {
    window: browser,
    navigator: { onLine: true },
    WebSocket: Socket,
    fetch: () => new Promise<Response>((resolve) => waiting.push(resolve)),
  };
  for (const [key, value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const started: Room[] = [];
  const listener = listenForWatchRequests((value) => started.push(value));
  const socket = sockets[0];
  socket.notify({ matchId: "bad" });
  assert.equal(waiting.length, 0);
  socket.notify(room);
  waiting[0](Response.json([next]));
  await flush();
  socket.notify(room);
  waiting[1](new Response(null, { status: 401 }));
  await flush();
  socket.notify(room);
  socket.notify({ ...next, title: "通知ではなく一覧のタイトルを使う" });
  waiting[3](Response.json([next]));
  waiting[2](Response.json([room]));
  await flush();
  assert.deepEqual(started, [next]);
  socket.notify(room);
  listener.cancel();
  waiting[4](Response.json([room]));
  await flush();
  socket.notify(room);
  socket.close();
  waiting[5](Response.json([room]));
  await flush();
  assert.deepEqual(started, [next]);
  assert.ok(retry);
  retry();
  assert.equal(sockets.length, 2);
  socket.notify(room);
  assert.equal(waiting.length, 6);
  sockets[1].notify(room);
  listener.stop();
  waiting[6](Response.json([room]));
  browser.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(sockets.length, 2);
  assert.deepEqual(started, [next]);
});
