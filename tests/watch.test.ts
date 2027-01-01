import assert from "node:assert/strict";
import { test } from "node:test";
import { scorePage, countPoints, parseMatch, visibleMatch, scoreRows, resultRemaining } from "../src/watch.ts";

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
test("別の対戦と不完全な発表結果を表示しない", () => {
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

test("入力中は参加順、公開時は勝利条件順で未入力を最後にする", () => {
  const hidden = parseMatch(target, raw);
  assert.ok(hidden);
  assert.deepEqual(
    scoreRows(hidden).map((p) => [p.displayName, p.points]),
    [
      ["B", null],
      ["A", null],
      ["C", null],
    ],
  );
  for (const low of [false, true]) {
    const active = parseMatch(target, {
      ...raw,
      live: true,
      low,
      players: [...raw.players, { displayName: "D", ready: true, points: 0 }],
    });
    assert.ok(active);
    assert.deepEqual(
      scoreRows(active).map((p) => p.points),
      low ? [-100, 0, 1000, null] : [1000, 0, -100, null],
    );
    assert.ok(scoreRows(active).every((p) => !p.winner));
  }
});

test("同点の勝者を全員強調し、発表から60秒で結果を隠す", () => {
  const result = parseMatch(target, {
    ...raw,
    endedAt: 100,
    nextMatchId: null,
    players: [raw.players[0], raw.players[1], { ...raw.players[1], displayName: "D" }],
  });
  assert.ok(result);
  assert.deepEqual(
    scoreRows(result).map((p) => [p.displayName, p.winner]),
    [
      ["A", true],
      ["D", true],
      ["B", false],
    ],
  );
  const watch = { snapshot: { match: result, checkedAt: 159000 }, showQR: true };
  assert.equal(visibleMatch(watch, 159999), result);
  assert.equal(visibleMatch(watch, 160000), null);
});

test("発表59秒後に取得した操作画面は次の取得を待たず1秒後に再戦待ちになる", () => {
  assert.equal(resultRemaining(100, 159000), 1000);
  assert.equal(resultRemaining(100, 159999), 1);
  assert.equal(resultRemaining(100, 160000), 0);
  assert.equal(resultRemaining(100, 164000), 0);
});

test("発表から6秒間は同点の勝者を紹介し、残る54秒で全員の得点を巡回する", () => {
  const players = Array.from({ length: 12 }, (_, i) => ({
    displayName: String(i),
    points: i < 5 ? 0 : i * 100,
    ready: true,
  }));
  const result = parseMatch(target, { ...raw, low: true, endedAt: 100, nextMatchId: null, players });
  assert.ok(result);
  const at = (ms: number) => scorePage(result, 100000 + ms, false);
  assert.deepEqual(
    at(0).players.map((p) => p.seat),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    at(5999).players.map((p) => p.seat),
    [4],
  );
  assert.ok(at(5999).podium);
  assert.ok(!at(6000).podium);
  assert.equal(at(6000).players.length, 8);
  assert.equal(at(32999).page, 0);
  assert.equal(at(33000).page, 1);
  assert.equal(at(59999).players.at(-1)?.seat, 11);
});

test("得点は増減とも整数の最小単位で補間し、最後は確定値と一致する", () => {
  for (const [start, end] of [
    [-325, 0],
    [1400, -101],
    [101, 101],
  ]) {
    assert.equal(countPoints(start, end, 0), start);
    assert.equal(countPoints(start, end, 0.5), Math.round(start + (end - start) * 0.875));
    assert.equal(countPoints(start, end, 1.1), end);
  }
});

test("画面間の通知に得点が混入しても非公開中の表示には使わない", () => {
  const match = parseMatch(target, raw);
  assert.ok(match && !match.live && !match.endedAt);
  const page = scorePage({ ...match, players: raw.players }, 1000, true);
  assert.deepEqual(
    page.players.map((p) => [p.displayName, p.points]),
    [
      ["B", null],
      ["A", null],
      ["C", null],
    ],
  );
});

test("25人同点でも6秒以内に全員の勝者紹介ページを表示する", () => {
  const players = Array.from({ length: 25 }, (_, i) => ({ displayName: String(i), points: 0, ready: true }));
  const match = parseMatch(target, { ...raw, endedAt: 100, nextMatchId: null, players });
  assert.ok(match);
  const seen = new Set<number>();
  let now = 100000;
  while (now < 106000) {
    const page = scorePage(match, now, false);
    assert.ok(page.podium);
    for (const player of page.players) seen.add(player.seat);
    assert.ok(page.nextDelay > 0);
    now += Math.min(1000 - (now % 1000), page.nextDelay);
  }
  assert.equal(now, 106000);
  assert.equal(seen.size, 25);
  assert.equal(scorePage(match, now, false).podium, false);
});
