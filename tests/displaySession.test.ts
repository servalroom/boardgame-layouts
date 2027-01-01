import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { currentDisplays, reportDisplay } from "../src/displaySession.ts";

test("テレビごとに最終通知を確認し、12秒間応答のない画面だけを除く", () => {
  const a = { id: "a", visible: true, full: true, awake: true, at: 1000 };
  const b = { ...a, id: "b", visible: false, at: 5000 };
  const entries = new Map([
    [a.id, a],
    [b.id, b],
  ]);
  assert.deepEqual(currentDisplays(entries, 12999), [a, b]);
  assert.deepEqual(currentDisplays(entries, 13000), [b]);
  assert.deepEqual(currentDisplays(entries, 17000), []);
});

class Lock extends EventTarget {
  released = false;
  async release() {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}

test("テレビの表示状態に合わせてスリープ抑止を管理し、終了後は通知しない", async (t) => {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let poll: (() => void) | undefined;
  const messages: { awake?: boolean; closed?: boolean }[] = [];
  const requests: ((lock: Lock) => void)[] = [];
  const stubs = {
    window: Object.assign(new EventTarget(), {
      setInterval(fn: () => void) {
        poll = fn;
        return 1;
      },
      clearInterval() {
        poll = undefined;
      },
    }),
    document: page,
    navigator: { wakeLock: { request: () => new Promise<Lock>((resolve) => requests.push(resolve)) } },
    BroadcastChannel: class {
      postMessage(message: (typeof messages)[number]) {
        messages.push(message);
      }
      close() {}
    },
  };
  for (const [key, value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const stop = reportDisplay("test");
  const first = new Lock();
  requests[0](first);
  await flush();
  assert.equal(messages.at(-1)?.awake, true);
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(first.released, true);
  assert.equal(messages.at(-1)?.awake, false);
  poll?.();
  assert.equal(requests.length, 1);

  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  const second = new Lock();
  requests[1](second);
  await flush();
  assert.equal(messages.at(-1)?.awake, true);
  await second.release();
  assert.equal(messages.at(-1)?.awake, false);
  assert.ok(poll);
  poll();
  poll();
  assert.equal(requests.length, 3);
  stop();
  assert.equal(poll, undefined);
  assert.equal(messages.at(-1)?.closed, true);
  const count = messages.length;
  const late = new Lock();
  requests[2](late);
  await flush();
  assert.equal(late.released, true);
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(messages.length, count);
  assert.equal(requests.length, 3);
});
