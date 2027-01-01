import { z } from "zod";
import { api, requestShelf } from "./shelf.ts";
import { rooms, type Room } from "./watch.ts";

const request = z.object({ roomId: z.uuid(), matchId: z.uuid() });

export function listenForWatchRequests(start: (room: Room) => void) {
  let socket: WebSocket | undefined;
  let retry: number | undefined;
  const pending = new Map<string, AbortController>();
  let delay = 5000;

  function cancel() {
    for (const controller of pending.values()) controller.abort();
    pending.clear();
  }
  async function receive(raw: unknown) {
    if (typeof raw !== "string") return;
    try {
      const { roomId, matchId } = request.parse(JSON.parse(raw));
      pending.get(roomId)?.abort();
      const controller = new AbortController();
      pending.set(roomId, controller);
      try {
        // 通知だけでは切り替えず、認証と未発表の対戦であることを再確認する。
        const active = rooms.parse(await requestShelf("/rooms", controller.signal));
        const target = active.find((room) => room.roomId === roomId && room.matchId === matchId);
        if (!controller.signal.aborted && target) start(target);
      } finally {
        if (pending.get(roomId) === controller) pending.delete(roomId);
      }
    } catch {
      // 不正な通知や接続失敗で現在の観戦を中断しない。
    }
  }
  function disconnect() {
    cancel();
    window.clearTimeout(retry);
    const old = socket;
    socket = undefined;
    old?.close();
  }
  function scheduleRetry() {
    retry = window.setTimeout(connect, delay);
    delay = Math.min(delay * 2, 60000);
  }
  function connect() {
    if (socket || !navigator.onLine) return;
    window.clearTimeout(retry);
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${api.replace("https:", "wss:")}/venue/events`);
    } catch {
      scheduleRetry();
      return;
    }
    socket = ws;
    ws.onopen = () => {
      if (socket === ws) delay = 5000;
    };
    ws.onmessage = ({ data }) => {
      if (socket === ws) void receive(data);
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      cancel();
      socket = undefined;
      scheduleRetry();
    };
  }
  window.addEventListener("online", connect);
  window.addEventListener("offline", disconnect);
  window.addEventListener("pageshow", connect);
  window.addEventListener("pagehide", disconnect);
  connect();
  return {
    cancel,
    stop() {
      window.removeEventListener("online", connect);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("pageshow", connect);
      window.removeEventListener("pagehide", disconnect);
      disconnect();
    },
  };
}
