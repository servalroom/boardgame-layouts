import assert from "node:assert/strict";
import { test } from "node:test";
import {
  minuteTick,
  remainingText,
  nextTickDelay,
  displayAt,
  endOfSession,
  type DirectorState,
} from "../src/director.ts";

const start = Date.parse("2026-09-01T15:01:00+09:00");
const end = Date.parse("2026-09-01T19:01:00+09:00");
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
    leaving: false,
    clock: "01:02",
    remainingMinutes: 0,
    scene: { kind: "countdown" },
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
  assert.equal(at(60 * minute + 1).scene.kind, "showcase");
  assert.equal(at(60 * minute).scene.kind, "suggestions");
  assert.equal(at(15 * minute + 1).scene.kind, "showcase");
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
    assert.equal(resumed.scene.kind, mode === "auto" ? "countdown" : "showcase");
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

test("端数のある開始時刻でも退場と次の作品を秒境界とは別に予約する", () => {
  const state = { ...auto, modeStartedAt: start + 1 };
  assert.equal(nextTickDelay(state, start + 19005), 756);
  assert.equal(displayAt(state, games, start + 19760).leaving, false);
  assert.equal(displayAt(state, games, start + 19761).leaving, true);
  assert.equal(nextTickDelay(state, start + 19766), 234);
  assert.equal(nextTickDelay(state, start + 20000), 1);
  assert.equal(displayAt(state, games, start + 20000).leaving, true);
  assert.deepEqual(displayAt(state, games, start + 20005).scene, { kind: "showcase", index: 1 });
});

test("同じ作品の継続や観戦中に退場を始めず、自動の時計・候補への遷移では開始する", () => {
  assert.equal(displayAt(auto, games.slice(0, 1), start + 19900).leaving, false);
  assert.equal(displayAt({ ...auto, watchingMatchId: "match" }, games, start + 19900).leaving, false);
  assert.equal(displayAt(auto, games, start + 39900).leaving, true);
  const state = { ...auto, endsAt: start + 60 * minute + 5500 };
  assert.equal(nextTickDelay(state, start + 5000), 260);
  assert.equal(displayAt(state, games, start + 5260).leaving, true);
  assert.equal(displayAt(state, games, start + 5500).scene.kind, "suggestions");
});

test("残り時間は60分以上で時間と分に分ける", () => {
  assert.deepEqual([0, 15, 59, 60, 61, 135].map(remainingText), [
    "0分",
    "15分",
    "59分",
    "1時間",
    "1時間1分",
    "2時間15分",
  ]);
});

test("時計は通常の分境界だけ動かし、復帰や時計の巻き戻しでは即時表示する", () => {
  const midnight = Date.parse("2026-09-02T00:00:00+09:00");
  for (const at of [start, midnight]) {
    assert.equal(minuteTick(at - 1000, at - 1), false);
    assert.equal(minuteTick(at - 1000, at), true);
    assert.equal(minuteTick(at - 1500, at + 500), true);
    assert.equal(minuteTick(at - 2001, at), false);
    assert.equal(minuteTick(at - 120000, at), false);
    assert.equal(minuteTick(at, at - 1), false);
  }
});

test("正時の5秒前から10秒後まで自動表示を時計に切り替え、手動と観戦には割り込まない", () => {
  const hour = Date.parse("2026-09-01T16:00:00+09:00");
  const state = { ...auto, modeStartedAt: hour - 15000, endsAt: null };
  const at = (ms: number) => displayAt(state, games, hour + ms);
  assert.equal(at(-5241).leaving, false);
  assert.equal(at(-5240).leaving, true);
  assert.equal(at(-5001).scene.kind, "showcase");
  for (let step = 1; step <= 5; step++) {
    const ms = (step - 6) * 1000;
    assert.deepEqual(at(ms).scene, { kind: "clock", lights: step });
    assert.deepEqual(at(ms + 999).scene, at(ms).scene);
  }
  assert.deepEqual(at(0).scene, { kind: "clock" });
  assert.equal(at(9999).scene.kind, "clock");
  assert.deepEqual(at(10000).scene, at(-5001).scene);
  assert.deepEqual(at(19999).scene, at(-5001).scene);
  assert.deepEqual(at(20000).scene, { kind: "showcase", index: 1 });
  assert.equal(displayAt({ ...state, mode: "showcase" }, games, hour).scene.kind, "showcase");
  assert.equal(displayAt({ ...state, watchingMatchId: "room" }, games, hour).scene.kind, "watch");
  assert.equal(displayAt({ ...state, endsAt: hour + 25 * minute }, games, hour).scene.kind, "clock");
});
test("日付をまたぐ時報も現在時刻に合わせ、手動・観戦・残り5分を優先する", () => {
  const midnight = Date.parse("2026-09-02T00:00:00+09:00");
  const now = midnight - 2100;
  const state = { ...auto, endsAt: null };
  assert.deepEqual(displayAt(state, games, now).scene, { kind: "clock", lights: 3 });
  assert.equal(displayAt(state, games, midnight).clock, "00:00");
  assert.deepEqual(displayAt({ ...state, mode: "clock" }, games, now).scene, { kind: "clock" });
  assert.equal(displayAt({ ...state, watchingMatchId: "room" }, games, now).scene.kind, "watch");
  assert.equal(displayAt({ ...state, endsAt: now + 5 * minute }, games, now).scene.kind, "countdown");
});
test("残り30分から候補と短時間作品を巡回し、5分以下では残り時間を優先する", () => {
  const at = (left: number) => displayAt(auto, games, end - left).scene;
  assert.equal(at(30 * minute + 1).kind, "suggestions");
  assert.equal(at(30 * minute).kind, "suggestions");
  assert.equal(at(30 * minute - 19999).kind, "suggestions");
  assert.deepEqual(at(30 * minute - 20000), { kind: "showcase", index: 0 });
  assert.deepEqual(at(30 * minute - 40000), { kind: "showcase", index: 3 });
  assert.deepEqual(at(29 * minute - 20000), { kind: "showcase", index: 5 });
  assert.deepEqual(at(16 * minute - 20000), { kind: "showcase", index: 5 });
  assert.equal(at(5 * minute + 1).kind, "clock");
  assert.equal(at(5 * minute).kind, "countdown");
  assert.equal(at(0).kind, "countdown");
  assert.equal(displayAt({ ...auto, mode: "clock" }, games, end).scene.kind, "clock");
});
