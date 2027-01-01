import { test } from "node:test";
import assert from "node:assert/strict";
import { audioFiles, adjacentTrack, readTitle, timestamp, playback, createTitleTimer } from "../src/music.ts";

test("テレビにはタイトルと再生状態だけを渡す", () => {
  const audio = { src: "blob:local", currentTime: 69.5, duration: NaN, paused: true };
  assert.deepEqual(playback("曲名", audio, null), {
    title: "曲名",
    elapsed: 69,
    duration: 0,
    playing: false,
    startedAt: null,
  });
  assert.equal(timestamp(69), "1:09");
  assert.equal(timestamp(3600), "60:00");
});
test("タグを読めないときは最後の拡張子だけを外す", async () => {
  assert.equal(await readTitle(new File([], "sample.1.WAV")), "sample.1");
  assert.equal(await readTitle(new File([], "夜の散歩.2.M4A")), "夜の散歩.2");
});

test("選択順を保ち、前後の曲へ両端から循環する", () => {
  const files = ["a.WAV", "b.txt", "c.mp3"].map((name) => new File([], name));
  assert.deepEqual(
    audioFiles(files).map((f) => f.name),
    ["a.WAV", "c.mp3"],
  );
  assert.equal(adjacentTrack(0, 2, -1), 1);
  assert.equal(adjacentTrack(1, 2, 1), 0);
  assert.equal(adjacentTrack(0, 1, -1), 0);
});

test("M4A は MIME 型の有無や拡張子の大小を問わず、他形式と混ぜて選択できる", () => {
  const files = [
    new File([], "a.m4a", { type: "audio/mp4" }),
    new File([], "b.mp3"),
    new File([], "c.M4A"),
    new File([], "d.wav"),
    new File([], "e.m4a.txt"),
    new File([], "f.mp4", { type: "audio/mp4" }),
  ];
  assert.deepEqual(
    audioFiles(files).map((file) => file.name),
    ["a.m4a", "b.mp3", "c.M4A", "d.wav"],
  );
});

test("曲紹介は再生開始から4秒間で、再生位置に依存しない", () => {
  const titleDuration = createTitleTimer(900);
  const audio = { currentTime: 30, duration: 50, paused: false };
  const { startedAt } = playback("曲名", audio, 1000);
  assert.equal(titleDuration(startedAt, 1000, 0), 4000);
  assert.equal(titleDuration(startedAt, 4999, 0), 1);
  assert.equal(titleDuration(startedAt, 5000, 0), 0);
});
test("再接続や再開、勝者発表で曲紹介をやり直さない", () => {
  assert.equal(createTitleTimer(1001)(1000, 1100, 0), 0);
  const titleDuration = createTitleTimer(900);
  assert.equal(titleDuration(null, 1100, 0), 0);
  assert.equal(titleDuration(1000, 1100, 1200), 0);
  assert.equal(titleDuration(1000, 1200, 1200), 0);
  assert.equal(titleDuration(1200, 1200, 1200), 4000);
});

test("勝者発表中に始まった曲は観戦を終了しても強調せず、次の曲から再開する", () => {
  const duration = createTitleTimer(900);
  assert.equal(duration(1000, 1100, 6000), 0);
  assert.equal(duration(1000, 1400, 0), 0);
  assert.equal(duration(1500, 1500, 0), 4000);
});
