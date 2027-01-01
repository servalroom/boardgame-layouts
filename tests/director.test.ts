import assert from "node:assert/strict";
import { test } from "node:test";
import { displayAt, endOfSession, type DirectorState } from "../src/director.ts";

const start = Date.parse("2026-09-01T15:00:00+09:00");
const end = Date.parse("2026-09-01T19:00:00+09:00");
const minute = 60_000;
const games = [25, null, 45, 20, 40, 10].map((playTimeMax, i) => ({
  id: String(i),
  playTimeMax,
}));
const auto: DirectorState = {
  mode: "auto",
  modeStartedAt: start,
  endsAt: end,
  watchingMatchId: null,
};

test("日本時間の当日に終了時刻を固定し、翌日に繰り越さない", () => {
  const now = Date.parse("2026-08-31T16:02:00Z");
  assert.equal(endOfSession(now, "19:00"), Date.parse("2026-09-01T10:00:00Z"));
  assert.equal(displayAt(auto, games, now).clock, "01:02");
  assert.deepEqual(displayAt(auto, games, now + 86400000), {
    colonOn: true,
    fadeOut: false,
    clock: "01:02",
    remainingMinutes: 0,
    scene: { kind: "clock" },
  });
  for (const invalid of ["24:00", "00:60", "9:00"]) {
    assert.throws(() => endOfSession(now, invalid), RangeError);
  }
});

test("終了未設定なら残りを隠し、時計の枠を飛ばして全作品を順番に紹介する", () => {
  const state = { ...auto, endsAt: endOfSession(start, "") };
  const at = (seconds: number) => displayAt(state, games, start + seconds * 1000);
  assert.equal(at(0).remainingMinutes, null);
  assert.deepEqual(
    [0, 19, 20, 40, 59, 60, 140, 180].map((t) => at(t).scene),
    [
      { kind: "showcase", index: 0 },
      { kind: "showcase", index: 0 },
      { kind: "showcase", index: 1 },
      { kind: "clock" },
      { kind: "clock" },
      { kind: "showcase", index: 2 },
      { kind: "showcase", index: 5 },
      { kind: "showcase", index: 0 },
    ],
  );
});

test("残り60分と15分の境界で切り替え、分の切り上げは表示だけに使う", () => {
  const at = (ms: number) => displayAt(auto, games, end - ms);
  assert.equal(at(60 * minute + 1).scene.kind, "clock");
  assert.equal(at(60 * minute).scene.kind, "suggestions");
  assert.equal(at(15 * minute + 1).scene.kind, "suggestions");
  assert.equal(at(15 * minute).scene.kind, "clock");
  assert.equal(at(1).remainingMinutes, 1);
  assert.equal(at(0).remainingMinutes, 0);
  const justShort = at(45 * minute - 1);
  assert.equal(justShort.remainingMinutes, 45);
  assert.deepEqual(justShort.scene, {
    kind: "suggestions",
    gameIds: ["4", "3", "5"],
  });
});

test("長め・中間・短めの候補を重複なく選び、元の作品順を保つ", () => {
  const input = Object.freeze([...games, games[2], { id: "bad", playTimeMax: 0 }]);
  assert.deepEqual(displayAt(auto, input, end - 45 * minute).scene, {
    kind: "suggestions",
    gameIds: ["2", "0", "5"],
  });
  assert.deepEqual(displayAt(auto, input, end - 20 * minute).scene, {
    kind: "suggestions",
    gameIds: ["3", "5"],
  });
});

test("空の一覧や上限不明の作品だけなら候補の代わりに時計を出す", () => {
  assert.equal(displayAt(auto, [], start).scene.kind, "clock");
  assert.equal(displayAt(auto, [games[1]], end - 30 * minute).scene.kind, "clock");
  assert.equal(displayAt(auto, [games[1]], start).scene.kind, "showcase");
});

test("観戦終了時に自動は残り時間を再評価し、手動は指定した表示に戻る", () => {
  for (const mode of ["auto", "showcase"] as const) {
    const state = { ...auto, mode, watchingMatchId: "match" };
    assert.deepEqual(displayAt(state, games, end - 5 * minute).scene, {
      kind: "watch",
      matchId: "match",
    });
    const resumed = displayAt({ ...state, watchingMatchId: null }, games, end - 5 * minute);
    assert.equal(resumed.scene.kind, mode === "auto" ? "clock" : "showcase");
  }
});

test("終了時刻の変更と手動指定を次の描画に反映する", () => {
  assert.equal(displayAt({ ...auto, endsAt: start + 30 * minute }, games, start).scene.kind, "suggestions");
  assert.equal(displayAt({ ...auto, mode: "clock" }, games, start).scene.kind, "clock");
  assert.equal(displayAt({ ...auto, mode: "suggestions" }, games, start).scene.kind, "suggestions");
});

test("コロンは毎秒切り替わり、分が変わっても位相が揃う", () => {
  for (const offset of [0, 60000]) {
    const at = (ms: number) => displayAt(auto, games, start + offset + ms).colonOn;
    assert.deepEqual([0, 999, 1000, 1999, 2000].map(at), [true, true, false, false, true]);
  }
});

test("次の秒で作品や場面が変わる場合だけフェードアウトする", () => {
  const at = (ms: number) => displayAt(auto, games, start + ms).fadeOut;
  assert.deepEqual([18999, 19000, 19999, 20000, 39000, 59000].map(at), [false, true, true, false, true, true]);
  assert.equal(displayAt(auto, games.slice(0, 1), start + 19000).fadeOut, false);
  assert.equal(displayAt({ ...auto, watchingMatchId: "match" }, games, start + 19000).fadeOut, false);
  assert.equal(displayAt(auto, games, end - 15 * minute - 1000).fadeOut, true);
});
