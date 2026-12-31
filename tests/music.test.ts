import { test } from "node:test";
import assert from "node:assert/strict";
import { readTitle, timestamp, playback } from "../src/music.ts";

test("テレビにはタイトルと再生状態だけを渡す", () => {
  const audio = { src: "blob:local", currentTime: 69.5, duration: NaN, paused: true };
  assert.deepEqual(playback("曲名", audio), { title: "曲名", elapsed: 69, duration: 0, playing: false });
  assert.equal(timestamp(69), "1:09");
  assert.equal(timestamp(3600), "60:00");
});
test("タグを読めないときは最後の拡張子だけを外す", async () => {
  assert.equal(await readTitle(new File([], "sample.1.WAV")), "sample.1");
});
