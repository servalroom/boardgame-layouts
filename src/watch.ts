import { z } from "zod";
import { api, requestShelf, ShelfError } from "./shelf.ts";

const room = z.object({ roomId: z.uuid(), matchId: z.uuid(), roomName: z.string(), title: z.string() });
export const rooms = z.array(room);
export type Room = z.infer<typeof room>;
const player = z.object({ displayName: z.string(), ready: z.boolean() });
const details = room.extend({
  version: z.int().positive(),
  gameRound: z.int().positive(),
  low: z.boolean(),
  endedAt: z.null().optional(),
});
// 非公開時は points を含まない型に落とし、参加順を保つ。
const match = z.discriminatedUnion("live", [
  details.extend({ live: z.literal(false), players: z.array(player) }),
  details.extend({ live: z.literal(true), players: z.array(player.extend({ points: z.int().nullable() })) }),
]);
export type Match = z.infer<typeof match>;
export type Snapshot = { match: Match; checkedAt: number };
export type Watch = { snapshot: Snapshot | null; showQR: boolean };

export function parseMatch(target: Room, data: unknown) {
  const value = match.parse(data);
  return value.matchId === target.matchId && value.roomId === target.roomId ? value : null;
}

export function visibleMatch(watch: Watch | null, now: number) {
  const snapshot = watch?.snapshot;
  return snapshot && now - snapshot.checkedAt < 40000 ? snapshot.match : null;
}

export function followMatch(target: Room, update: (value: Snapshot | null) => void, end: (message: string) => void) {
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
  function finish(message: string) {
    stop();
    end(message);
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
      const raw = await requestShelf(path, controller.signal);
      if (controller.signal.aborted) return;
      const current = parseMatch(target, raw);
      if (!current) return finish("対戦が切り替わりました");
      if (latest && current.version < latest.version) return;
      // 定期取得で同じ版が返った場合は鮮度だけを更新する。
      if (!latest || current.version > latest.version) latest = current;
      update({ match: latest, checkedAt: Date.now() });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ShelfError) {
        if ([401, 403].includes(error.status)) return finish("Shelf のログインを確認してください");
        if ([404, 410].includes(error.status)) return finish("対戦が終了しました");
      }
      update(null);
    } finally {
      if (active === controller) {
        active = undefined;
        if (pending) {
          pending = false;
          void refresh();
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
    if (stopped || socket || !navigator.onLine) return;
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
