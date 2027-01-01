import { z } from "zod";
import { api, requestShelf, ShelfError } from "./shelf.ts";

const room = z.object({ roomId: z.uuid(), matchId: z.uuid(), roomName: z.string(), title: z.string() });
export const rooms = z.array(room);
export type Room = z.infer<typeof room>;
const avatar = z
  .string()
  .regex(/^https:\/\/cdn\.discordapp\.com\/avatars\/\d+\/[a-zA-Z0-9_]+\.png$/)
  .catch("")
  .transform((url) => url || null);
const player = z.object({ avatarUrl: avatar.nullish(), displayName: z.string(), ready: z.boolean() });
const details = room.extend({
  gameId: z.uuid().nullish(),
  version: z.int().positive(),
  gameRound: z.int().positive(),
  low: z.boolean(),
  endedAt: z.null().optional(),
});
// 非公開時は points を含まない型に落とし、参加順を保つ。
const activeMatch = z.discriminatedUnion("live", [
  details.extend({ live: z.literal(false), players: z.array(player) }),
  details.extend({ live: z.literal(true), players: z.array(player.extend({ points: z.int().nullable() })) }),
]);
const published = details.extend({
  live: z.boolean(),
  endedAt: z.int().positive(),
  nextMatchId: z.uuid().nullable(),
  categories: z.array(z.string().trim().min(1).max(24)).min(2).max(8).optional().catch(undefined),
  players: z
    .array(
      player.extend({
        ready: z.literal(true),
        points: z.int(),
        breakdown: z.array(z.int()).min(2).max(8).optional().catch(undefined),
      }),
    )
    .min(1),
});
const match = z.union([activeMatch, published]);
export type Match = z.infer<typeof match>;
export type Snapshot = { match: Match; checkedAt: number };
export type Watch = { snapshot: Snapshot | null; showQR: boolean };

export function parseMatch(target: Room, data: unknown) {
  const value = match.parse(data);
  if (value.matchId !== target.matchId || value.roomId !== target.roomId) return null;
  if (value.endedAt) {
    const { categories, players } = value;
    // 全員分の内訳が揃い、各累計を整数で扱えて確定得点に一致するときだけ段階表示する。
    const complete =
      !value.live &&
      categories &&
      new Set(categories).size === categories.length &&
      players.every(({ breakdown, points }) => {
        if (breakdown?.length !== categories.length) return false;
        let total = 0;
        for (const delta of breakdown) {
          total += delta;
          if (!Number.isSafeInteger(total)) return false;
        }
        return total === points;
      });
    if (!complete) {
      delete value.categories;
      for (const row of players) delete row.breakdown;
    }
  }
  return value;
}

export const resultDuration = 60_000;
export function resultRemaining(endedAt: number, now: number) {
  return Math.max(0, endedAt * 1000 + resultDuration - now);
}
export function resultOver(match: Match, now: number) {
  return !!match.endedAt && resultRemaining(match.endedAt, now) === 0;
}
export function scoreRows(match: Match, category?: number) {
  const rows = match.players.map((player, seat) => {
    const { displayName, ready, avatarUrl } = player;
    const row = { displayName, ready, avatarUrl, seat };
    if (category !== undefined && match.endedAt && "breakdown" in player && player.breakdown) {
      const points = player.breakdown.slice(0, category + 1).reduce((sum, delta) => sum + delta, 0);
      return { ...row, points, delta: player.breakdown[category] };
    }
    const points = (match.live || match.endedAt) && "points" in player ? player.points : null;
    return { ...row, points, delta: null };
  });
  // 項目発表中は参加順を保ち、確定得点や勝者を先に並び順から推測させない。
  if (category !== undefined) return rows.map((row) => ({ ...row, winner: false }));
  if (match.live || match.endedAt)
    rows.sort((a, b) => {
      if (a.points === null) return b.points === null ? 0 : 1;
      if (b.points === null) return -1;
      return match.low ? a.points - b.points : b.points - a.points;
    });
  return rows.map((row) => ({ ...row, winner: !!match.endedAt && row.points === rows[0].points }));
}

export function visibleMatch(watch: Watch | null, now: number) {
  const snapshot = watch?.snapshot;
  return snapshot && !resultOver(snapshot.match, now) && now - snapshot.checkedAt < 40000 ? snapshot.match : null;
}

export function followMatch(
  target: Room,
  update: (value: Snapshot | null) => void,
  end: (message: string, unauthorized?: boolean) => void,
  rematch?: (room: Room) => void,
) {
  const path = `/rooms/${target.roomId}/matches/${target.matchId}`;
  let latest: Match | undefined;
  let stopped = false;
  let active: AbortController | undefined;
  let socket: WebSocket | undefined;
  let retry: number | undefined;
  let pending = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    active?.abort();
    socket?.close();
    window.clearTimeout(retry);
    window.clearInterval(poll);
    window.removeEventListener("offline", offline);
    window.removeEventListener("online", resume);
    window.removeEventListener("pageshow", resume);
    document.removeEventListener("visibilitychange", visible);
  }
  function finish(message: string, unauthorized = false) {
    stop();
    end(message, unauthorized);
  }
  async function refresh() {
    if (stopped || !navigator.onLine) return;
    if (active) {
      pending = true;
      return;
    }
    const controller = new AbortController();
    active = controller;
    try {
      const raw = await requestShelf(`${path}?follow=1`, controller.signal);
      if (controller.signal.aborted) return;
      const current = parseMatch(target, raw);
      if (!current) return finish("対戦が切り替わりました");
      if (latest && current.version < latest.version) return;
      // 定期取得で同じ版が返った場合は鮮度だけを更新する。
      if (!latest || current.version > latest.version) latest = current;
      const now = Date.now();
      if (latest.endedAt) {
        const old = socket;
        socket = undefined;
        old?.close();
        if (rematch && latest.nextMatchId && latest.nextMatchId !== target.matchId && resultOver(latest, now)) {
          stop();
          rematch({ ...target, matchId: latest.nextMatchId });
          return;
        }
      }
      update({ match: latest, checkedAt: now });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ShelfError) {
        if ([401, 403].includes(error.status)) return finish("Shelf のログインを確認してください", true);
        if ([404, 410].includes(error.status)) return finish("対戦が終了しました");
      }
      update(null);
    } finally {
      if (active === controller) {
        active = undefined;
        if (pending) {
          pending = false;
          void refresh();
        } else if (latest?.endedAt && !stopped && navigator.onLine) {
          // 発表後はソケットが閉じるため、一時的な取得失敗後も再戦を確認する。
          window.clearTimeout(retry);
          retry = window.setTimeout(refresh, 5000);
        }
      }
    }
  }

  function invalidate() {
    active?.abort();
    active = undefined;
    pending = false;
    update(null);
  }
  function connect() {
    if (stopped || latest?.endedAt || socket || !navigator.onLine) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${api.replace("https:", "wss:")}${path}/events`);
    } catch {
      // WebSocket がブラウザで禁止されていても定期取得を続ける。
      return;
    }
    socket = ws;
    ws.onopen = () => {
      if (socket === ws) void refresh();
    };
    ws.onmessage = (event) => {
      if (socket === ws && event.data === "changed") void refresh();
    };
    ws.onclose = () => {
      if (stopped || socket !== ws) return;
      socket = undefined;
      update(null);
      // 再接続より時間のかかる GET も中断せず、完了後に再確認する。
      // WebSocket の接続失敗時も GET で 410 と一時的な通信断を区別する。
      void refresh();
      retry = window.setTimeout(connect, 5000);
    };
  }
  function offline() {
    window.clearTimeout(retry);
    socket?.close();
    socket = undefined;
    invalidate();
  }
  function resume() {
    invalidate();
    void refresh();
    connect();
  }
  function visible() {
    if (document.visibilityState === "visible") resume();
  }
  const poll = window.setInterval(refresh, 30000);
  window.addEventListener("offline", offline);
  window.addEventListener("online", resume);
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", visible);
  void refresh();
  connect();
  return stop;
}

export const podiumDuration = 6000;
const categoryDuration = 4000;

// 発表時刻を起点に各項目、勝者紹介、結果一覧を計算し、再接続後も同じ60秒枠の途中から再開する。
function resultStage(match: Match, now: number) {
  if (!match.endedAt) return { category: null, podium: false, position: null, duration: 0, quietUntil: 0 };
  const elapsed = Math.max(0, now - match.endedAt * 1000);
  const names = match.categories ?? [];
  const podiumStart = names.length * categoryDuration;
  const podiumEnd = podiumStart + podiumDuration;
  const quietUntil = match.endedAt * 1000 + podiumEnd;
  if (elapsed < podiumStart) {
    const index = Math.floor(elapsed / categoryDuration);
    const category = { name: names[index], index, count: names.length };
    return { category, podium: false, position: elapsed % categoryDuration, duration: categoryDuration, quietUntil };
  }
  const podium = elapsed < podiumEnd;
  return {
    category: null,
    podium,
    position: elapsed - (podium ? podiumStart : podiumEnd),
    duration: podium ? podiumDuration : resultDuration - podiumEnd,
    quietUntil,
  };
}

export function scorePage(match: Match, now: number, join: boolean) {
  const { category, podium, position, duration, quietUntil } = resultStage(match, now);
  const rows = scoreRows(match, category?.index);
  const players = podium ? rows.filter((p) => p.winner) : rows;
  const size = join || podium ? 4 : 8;
  const pages = Math.max(1, Math.ceil(players.length / size));
  const page =
    position === null
      ? Math.floor(now / 10000) % pages
      : Math.min(pages - 1, Math.floor((position * pages) / duration));
  const nextDelay = position === null ? Infinity : Math.max(1, Math.ceil(((page + 1) * duration) / pages) - position);
  return {
    category,
    podium,
    quietUntil,
    page,
    pages,
    nextDelay,
    players: players.slice(page * size, (page + 1) * size),
  };
}

export function countPoints(from: number, to: number, progress: number) {
  if (progress >= 1) return to;
  return Math.round(from + (to - from) * (1 - (1 - progress) ** 3));
}
