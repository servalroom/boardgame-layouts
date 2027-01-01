import { Icon } from "./Icon.tsx";
import { useEffect, useState, useRef, useCallback } from "react";
import type { Work } from "./catalog.ts";
import { parseGames, requestShelf, shelf, ShelfError } from "./shelf.ts";

export function ShelfPanel({ onLoad }: { onLoad: (games: Work[]) => void }) {
  const pending = useRef<AbortController | null>(null);
  const [status, setStatus] = useState("読み込み中…");
  const [busy, setBusy] = useState(true);
  const offline = useCallback(() => {
    pending.current?.abort();
    setBusy(false);
    setStatus("オフライン");
  }, []);
  const refresh = useCallback(() => {
    if (!navigator.onLine) return offline();
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    requestShelf("/games", signal)
      .then(parseGames)
      .then((games) => {
        if (signal.aborted) return;
        onLoad(games);
        setStatus(`${games.length} 作品`);
      })
      .catch((error) => {
        if (signal.aborted) return;
        if (error instanceof ShelfError && [401, 403].includes(error.status)) {
          onLoad([]);
          setStatus(error.status === 401 ? "ログインが必要です" : "アクセスできません");
        } else setStatus(navigator.onLine ? "取得失敗・再試行予定" : "オフライン");
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
  }, [onLoad, offline]);
  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 5 * 60 * 1000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      pending.current?.abort();
    };
  }, [refresh, offline]);
  return (
    <div className="shelf">
      <a href={shelf} target="_blank" rel="noopener noreferrer">
        Shelf <Icon name="external" />
      </a>
      <span role="status">{status}</span>
      <button type="button" disabled={busy} onClick={refresh}>
        再読込
      </button>
    </div>
  );
}
