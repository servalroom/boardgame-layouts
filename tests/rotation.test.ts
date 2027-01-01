import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createRotation, type Broadcast } from "../src/rotation.ts";
import type { Room, Snapshot } from "../src/watch.ts";

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const sessions = new Map<
    string,
    { update: (s: Snapshot | null) => void; end: (s: string, unauthorized?: boolean) => void }
  >();
  let value: Broadcast;
  const show = createRotation(
    (v) => {
      value = v;
    },
    () => {},
    (room, update, end) => {
      assert.ok(!sessions.has(room.matchId));
      sessions.set(room.matchId, { update, end });
      return () => {
        sessions.delete(room.matchId);
      };
    },
  );
  t.after(() => show.stop());
  function room(id: string): Room {
    return { roomId: id, matchId: id, roomName: id, title: id };
  }
  function send(id: string, endedAt?: number, nextMatchId: string | null = null) {
    const base = { ...room(id), gameRound: 1, version: 1, live: false as const, low: false };
    sessions.get(id)?.update({
      checkedAt: Date.now(),
      match: endedAt
        ? { ...base, endedAt, nextMatchId, players: [{ displayName: id, ready: true, points: 100 }] }
        : { ...base, players: [] },
    });
  }
  for (const id of ["A", "B"]) {
    show.add(room(id));
    send(id);
  }
  return { show, send, sessions, room, read: () => value, selected: () => value.watch?.snapshot?.match.matchId };
}

test("20秒交代で QR の設定は対戦別に維持し、停止後の遅延応答を捨てる", (t) => {
  const { show, sessions, read, selected, room, send } = setup(t);
  show.toggle("A", false);
  show.add(room("A"));
  assert.equal(read().count, 2);
  t.mock.timers.tick(19999);
  assert.equal(selected(), "A");
  t.mock.timers.tick(1);
  assert.equal(selected(), "B");
  assert.equal(read().watch?.showQR, true);
  send("A");
  send("B");
  t.mock.timers.tick(20000);
  assert.equal(selected(), "A");
  assert.equal(read().watch?.showQR, false);
  const late = sessions.get("A");
  sessions.get("A")?.end("終了");
  assert.equal(selected(), "B");
  show.stop();
  assert.equal(sessions.size, 0);
  show.add(room("C"));
  send("C");
  late?.end("終了");
  late?.update(null);
  assert.equal(selected(), "C");
});

test("別卓の発表を優先し、重なった結果を再取得しても1回ずつ60秒表示する", (t) => {
  const { read, send, selected } = setup(t);
  send("B", 100);
  send("A", 100);
  assert.equal(selected(), "B");
  t.mock.timers.tick(30000);
  send("A", 100);
  send("B", 100);
  assert.equal(read().watch?.snapshot?.match.endedAt, 100);
  t.mock.timers.tick(30000);
  assert.equal(selected(), "A");
  assert.equal(read().watch?.snapshot?.match.endedAt, 160);
  t.mock.timers.tick(30000);
  send("A", 100);
  send("B", 100);
  assert.equal(read().watch?.snapshot?.match.endedAt, 160);
  t.mock.timers.tick(30000);
  assert.equal(read().watch, null);
  assert.equal(read().waiting, true);
  send("B", 100);
  assert.equal(read().watch, null);
});

test("再戦は発表枠を使い切ってから追跡し、受信済みなら二重購読しない", (t) => {
  const { show, room, send, selected, sessions } = setup(t);
  send("A", 100, "C");
  send("B", 100, "D");
  show.add(room("C"));
  send("C");
  t.mock.timers.tick(30000);
  send("B", 100, "D");
  t.mock.timers.tick(30000);
  assert.equal(selected(), "B");
  assert.deepEqual([...sessions.keys()], ["B", "C"]);
  t.mock.timers.tick(60000);
  assert.deepEqual([...sessions.keys()], ["C", "D"]);
});

test("認証が失効したら他卓の得点も残さず全購読を解除する", (t) => {
  const { read, sessions } = setup(t);
  sessions.get("B")?.end("認証切れ", true);
  assert.equal(sessions.size, 0);
  assert.equal(read().watch, null);
  assert.equal(read().waiting, false);
});

test("発表待ちの卓が通信断なら次の卓を先に発表し、復旧後も発表中の卓を割り込まない", (t) => {
  const { show, room, send, sessions, selected, read } = setup(t);
  show.add(room("C"));
  send("C");
  send("A", 100);
  send("B", 100);
  send("C", 100);
  sessions.get("B")?.update(null);
  t.mock.timers.tick(30000);
  send("C", 100);
  t.mock.timers.tick(30000);
  assert.equal(selected(), "C");
  t.mock.timers.tick(30000);
  send("C", 100);
  send("B", 100);
  t.mock.timers.tick(29999);
  assert.equal(selected(), "C");
  t.mock.timers.tick(1);
  assert.equal(selected(), "B");
  assert.equal(read().watch?.snapshot?.match.endedAt, 220);
  t.mock.timers.tick(60000);
  assert.equal(read().waiting, true);
});

test("観戦中の終了通知が61秒遅れても発表し、初回取得で見つかった古い結果は流さない", (t) => {
  const { show, room, send, sessions, read, selected } = setup(t);
  sessions.get("A")?.update(null);
  t.mock.timers.tick(61000);
  send("B");
  show.add(room("C"));
  send("C", 100);
  assert.equal(selected(), "B");
  send("A", 100);
  assert.equal(selected(), "A");
  assert.equal(read().watch?.snapshot?.match.endedAt, 161);
  t.mock.timers.tick(30000);
  send("A", 100);
  send("B");
  t.mock.timers.tick(29999);
  assert.equal(selected(), "A");
  t.mock.timers.tick(1);
  send("A", 100);
  assert.equal(selected(), "B");
});

for (const mode of ["自動追跡", "先行通知", "先行通知後に再表示"]) {
  test(`再戦時は同じ卓の QR 設定を引き継ぎ、登録後の変更を優先する（${mode}）`, (t) => {
    const { show, sessions, send, room, read, selected } = setup(t);
    sessions.get("B")?.end("終了");
    show.toggle("A", false);
    send("A", 100);
    const rematch = { ...room("A"), matchId: "A2" };
    if (mode !== "自動追跡") {
      show.add(rematch);
      if (mode === "先行通知後に再表示") show.toggle("A2", true);
      show.add(rematch);
    }
    send("A", 100, "A2");
    t.mock.timers.tick(60000);
    sessions.get("A2")?.update({
      checkedAt: Date.now(),
      match: { ...rematch, gameRound: 2, version: 1, live: false, low: false, players: [] },
    });
    assert.equal(selected(), "A2");
    assert.equal(read().watch?.showQR, mode === "先行通知後に再表示");
  });
}
