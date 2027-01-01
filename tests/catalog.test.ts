import { coverStrip, displayTitle } from "../src/catalog.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { coverWarmth, duration, landscape } from "../src/catalog.ts";
test("時間の範囲と上限不明を区別する", () => {
  const work = { id: "a", title: "A", playTimeMax: null };
  assert.equal(duration(work), null);
  assert.equal(duration({ ...work, playTimeMin: 20 }), "20分〜");
  assert.equal(duration({ ...work, playTimeMin: 20, playTimeMax: 30 }), "20〜30分");
  assert.equal(duration({ ...work, playTimeMin: 20, playTimeMax: 20 }), "20分");
});
test("横スクロール背景は日中と深夜は中立で、18時を中心に分単位で色づく", () => {
  assert.deepEqual(
    ["00:00", "13:59", "14:00", "16:00", "18:00", "20:00", "22:00", "23:59"].map(coverWarmth),
    [0, 0, 0, 0.5, 1, 0.5, 0, 0],
  );
  assert.ok(coverWarmth("17:59") < 1);
  assert.equal(coverWarmth("17:59"), coverWarmth("18:01"));
  assert.ok(coverWarmth("21:59") > 0);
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

test("長い作品名だけ副題と拡張名の境界で改行する", () => {
  assert.equal(displayTitle("潮風の航路 拡張"), "潮風の航路 拡張");
  assert.equal(
    displayTitle("潮風の航路 〜忘れられた灯台の物語〜　拡張セット 海の街"),
    "潮風の航路\n〜忘れられた灯台の物語〜\n拡張セット 海の街",
  );
});

test("背景は失敗画像と重複を除き、少数でも一周が画面幅を満たす", () => {
  const works = ["a", "a", "b", "c", undefined].map((cover, i) => ({
    id: String(i),
    title: "作品",
    cover,
    playTimeMax: null,
  }));
  assert.deepEqual(coverStrip(works, new Set()), ["a", "b", "c"]);
  assert.deepEqual(coverStrip(works, new Set(["b"])), ["a", "c", "a", "c"]);
  assert.deepEqual(coverStrip(works, new Set(["a", "c"])), ["b"]);
  assert.deepEqual(coverStrip(works, new Set(["a", "b", "c"])), []);
});
