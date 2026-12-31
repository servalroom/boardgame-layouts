import { test } from "node:test";
import assert from "node:assert/strict";
import { duration, landscape } from "../src/catalog.ts";
test("時間の範囲と上限不明を区別する", () => {
  const work = { id: "a", title: "A", playTimeMax: null };
  assert.equal(duration(work), null);
  assert.equal(duration({ ...work, playTimeMin: 20 }), "20分〜");
  assert.equal(duration({ ...work, playTimeMin: 20, playTimeMax: 30 }), "20〜30分");
  assert.equal(duration({ ...work, playTimeMin: 20, playTimeMax: 20 }), "20分");
});
test("日本時間の朝・夕・夜に風景を切り替える", () => {
  assert.deepEqual(["04:59", "05:00", "15:59", "16:00", "18:59", "19:00"].map(landscape), [
    "night",
    "day",
    "day",
    "sunset",
    "sunset",
    "night",
  ]);
});
