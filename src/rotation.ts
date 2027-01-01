import { followMatch, resultDuration, resultRemaining, type Room, type Snapshot, type Watch } from "./watch.ts";

const interval = 20_000;
type Entry = {
  room: Room;
  stop: () => void;
  snapshot: Snapshot | null;
  showQR: boolean;
  seenActive: boolean;
  startedAt?: number;
  done: boolean;
};

export type Broadcast = {
  watch: Watch | null;
  room: Room | null;
  count: number;
  waiting: boolean;
};

// 購読と発表待ちの一覧は操作画面に留め、テレビには選択した対戦だけを送る。
export function createRotation(
  display: (value: Broadcast) => void,
  failure: (message: string) => void,
  follow = followMatch,
) {
  const entries = new Map<string, Entry>();
  const results = new Set<Entry>();
  let current: Entry | undefined;
  let until = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    if (current?.startedAt !== undefined && resultRemaining(current.startedAt, now) === 0) {
      current.done = true;
      results.delete(current);
      current = undefined;
    }
    for (const entry of entries.values()) {
      const match = entry.snapshot?.match;
      const next = match?.endedAt ? match.nextMatchId : null;
      if (entry.done && next && next !== entry.room.matchId) {
        remove(entry);
        if (entries.has(next)) refresh();
        else add({ ...entry.room, matchId: next }, entry.showQR);
        return;
      }
    }
    const active = [...entries.values()].filter((entry) => !entry.done);

    const ready = active.filter((e) => e.snapshot && now - e.snapshot.checkedAt < 40_000);
    const pool = (ready.length ? ready : active).filter((e) => !results.has(e));
    let next = current;
    // 復旧待ちの卓は飛ばし、復旧しても進行中の発表を中断しない。
    const result = current?.startedAt !== undefined ? current : [...results].find((entry) => ready.includes(entry));
    if (result) {
      next = result;
      // 遅れて順番が来た卓も、発表枠を丸ごと使う。再取得では起点を動かさない。
      next.startedAt ??= now / 1000;
      until = next.startedAt * 1000 + resultDuration;
    } else if (!pool.length) {
      next = active[0];
      until = now + interval;
    } else if (!current || !pool.includes(current) || now >= until) {
      next = pool[((current ? pool.indexOf(current) : -1) + 1) % pool.length];
      until = now + interval;
    }
    current = next;
    const snapshot = current?.snapshot;
    const startedAt = current?.startedAt;
    // 元の発表時刻は購読側に保持する。会場の表示時計だけを発表開始に合わせる。
    const selected = snapshot?.match.endedAt
      ? startedAt === undefined
        ? null
        : { ...snapshot, match: { ...snapshot.match, endedAt: startedAt } }
      : snapshot;
    display({
      room: current?.snapshot?.match ?? current?.room ?? null,
      count: active.length,
      waiting: !current && entries.size > 0,
      watch: current ? { snapshot: selected ?? null, showQR: current.showQR } : null,
    });
    if (current) timer = setTimeout(refresh, Math.max(1, until - now));
  }

  function remove(entry: Entry) {
    entries.delete(entry.room.matchId);
    results.delete(entry);
    if (current === entry) current = undefined;
    entry.stop();
  }

  function add(room: Room, inheritedQR?: boolean) {
    if (entries.has(room.matchId)) return;
    // 発表中に再戦通知が先着した場合も、同じ卓で直近に登録した対戦の設定を初期値にする。
    const showQR =
      inheritedQR ?? [...entries.values()].reverse().find((e) => e.room.roomId === room.roomId)?.showQR ?? true;
    const entry: Entry = { room, showQR, snapshot: null, seenActive: false, done: false, stop: () => {} };
    entries.set(room.matchId, entry);
    const subscribed = () => entries.get(room.matchId) === entry;
    entry.stop = follow(
      room,
      (snapshot) => {
        if (!subscribed()) return;
        entry.snapshot = snapshot;
        if (snapshot && !snapshot.match.endedAt) entry.seenActive = true;
        if (snapshot?.match.endedAt && !entry.done && !results.has(entry)) {
          // 初回取得時にすでに古い結果だけを除外する。通信断で遅れた終了通知も一度は発表する。
          if (!entry.seenActive && !resultRemaining(snapshot.match.endedAt, Date.now())) entry.done = true;
          else results.add(entry);
        }
        refresh();
      },
      (message, unauthorized) => {
        if (!subscribed()) return;
        if (unauthorized) stop();
        else remove(entry);
        if (!entries.size) failure(message);
        refresh();
      },
    );
    refresh();
  }
  function stop() {
    clearTimeout(timer);
    for (const entry of entries.values()) remove(entry);
    current = undefined;
  }
  return {
    add,
    stop,
    toggle(matchId: string, show: boolean) {
      const entry = entries.get(matchId);
      if (entry) {
        entry.showQR = show;
        refresh();
      }
    },
  };
}
