import { test } from "node:test";
import assert from "node:assert/strict";
import { broadcast, subscribe, initialState, type ScreenState } from "../src/session.ts";

test("後から開いたテレビと再接続したテレビに最新の設定を送る", { timeout: 3000 }, async (t) => {
  const id = crypto.randomUUID();
  const control = new BroadcastChannel(id);
  t.after(() => control.close());
  const state = initialState(1);
  broadcast(control, state);
  async function connect() {
    const tv = new BroadcastChannel(id);
    try {
      return await new Promise<ScreenState>((resolve) => subscribe(tv, resolve));
    } finally {
      tv.close();
    }
  }
  assert.deepEqual(await connect(), state);
  state.director.endsAt = 5000;
  state.inset = 5;
  broadcast(control, state);
  assert.deepEqual(await connect(), state);
});

test("開いたままのテレビに終了時刻の変更を即時配信する", { timeout: 3000 }, async (t) => {
  const id = crypto.randomUUID();
  const control = new BroadcastChannel(id);
  const state = initialState(1);
  broadcast(control, state);
  const tv = new BroadcastChannel(id);
  t.after(() => {
    tv.close();
    control.close();
  });
  const received = new Promise<ScreenState>((resolve) => subscribe(tv, resolve));
  assert.deepEqual(await received, state);

  const updated = new Promise<ScreenState>((resolve) => {
    tv.addEventListener("message", (event) => resolve(event.data), { once: true });
  });
  const next = { ...state, inset: 3, director: { ...state.director, endsAt: 5000 } };
  broadcast(control, next);
  assert.deepEqual(await updated, next);
});
