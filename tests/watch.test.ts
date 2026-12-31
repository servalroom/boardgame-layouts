import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMatch, visibleMatch } from "../src/watch.ts";

const target = { roomId: crypto.randomUUID(), matchId: crypto.randomUUID(), roomName: "南", title: "森" };
const raw = {
  ...target,
  version: 2,
  gameRound: 1,
  low: false,
  live: false,
  players: [
    { displayName: "B", ready: true, points: -100, id: "private" },
    { displayName: "A", ready: true, points: 1000 },
    { displayName: "C", ready: false, points: null },
  ],
};

test("最後に公開では得点とIDを破棄して参加順だけを残す", () => {
  assert.deepEqual(parseMatch(target, raw)?.players, [
    { displayName: "B", ready: true },
    { displayName: "A", ready: true },
    { displayName: "C", ready: false },
  ]);
});
test("公開対戦では負の点数、0点、未入力を区別する", () => {
  const match = parseMatch(target, {
    ...raw,
    live: true,
    players: [...raw.players, { displayName: "D", ready: true, points: 0 }],
  });
  assert.ok(match?.live);
  assert.deepEqual(
    match.players.map((p) => p.points),
    [-100, 1000, null, 0],
  );
});
test("別の対戦と終了後の結果を表示しない", () => {
  assert.equal(parseMatch(target, { ...raw, matchId: crypto.randomUUID() }), null);
  assert.equal(parseMatch(target, { ...raw, roomId: crypto.randomUUID() }), null);
  assert.throws(() => parseMatch(target, { ...raw, endedAt: 123 }));
});
test("操作画面の更新が途絶えたらテレビ単独で観戦情報を消す", () => {
  const match = parseMatch(target, raw);
  assert.ok(match);
  const watch = { snapshot: { match, checkedAt: 100 }, showQR: true };
  assert.equal(visibleMatch(watch, 40099), match);
  assert.equal(visibleMatch(watch, 40100), null);
});
