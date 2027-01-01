import assert from "node:assert/strict";
import { test } from "node:test";
import { currentDisplays } from "../src/displaySession.ts";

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
