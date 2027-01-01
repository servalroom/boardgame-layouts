import assert from "node:assert/strict";
import { test } from "node:test";
import { displayAt } from "../src/director.ts";
import { changeRate, rehearsalNow, startRehearsal } from "../src/rehearsal.ts";

const real = Date.parse("2026-06-01T01:00:00+09:00");
const games = [{ id: "a", playTimeMax: 10 }];

test("正時の5秒前で止め、再生・倍率変更・再接続でも同じ時刻を表示する", () => {
  const paused = startRehearsal(real, "17:59:54", "");
  assert.equal(paused.director.endsAt, null);
  const at = (run: typeof paused, ms: number) => displayAt(run.director, games, rehearsalNow(run, real + ms));
  assert.equal(at(paused, 30000).clock, "17:59");
  const fast = changeRate(paused, real + 30000, 10);
  assert.equal(at(fast, 30099).scene.kind, "showcase");
  assert.deepEqual(at(fast, 30100).scene, { kind: "clock", lights: 1 });
  const stop = changeRate(fast, real + 30100, 0);
  assert.deepEqual(at(stop, 90000), at(fast, 30100));
  const resume = changeRate(stop, real + 90000, 1);
  assert.deepEqual(at(resume, 94999).scene, { kind: "clock", lights: 5 });
  assert.equal(at(structuredClone(resume), 95000).clock, "18:00");
});

test("60倍速でも日本時間の当日の終了時刻から自動表示の境界を判定する", () => {
  const run = changeRate(startRehearsal(real, "18:30", "19:31"), real, 60);
  const at = (remaining: number, delta = 0) =>
    displayAt(run.director, games, rehearsalNow(run, real + (61 - remaining) * 1000 + delta));
  assert.equal(at(60, -1).scene.kind, "clock");
  assert.equal(at(60).scene.kind, "suggestions");
  assert.equal(at(30, -1).scene.kind, "suggestions");
  assert.equal(at(30).scene.kind, "suggestions");
  assert.equal(at(30, 334).scene.kind, "showcase");
  assert.equal(at(15, -1).scene.kind, "showcase");
  assert.equal(at(15).scene.kind, "clock");
  assert.equal(at(5, -1).scene.kind, "clock");
  assert.equal(at(5).scene.kind, "countdown");
  assert.equal(at(0, -1).remainingMinutes, 1);
  assert.equal(at(0).remainingMinutes, 0);
});
