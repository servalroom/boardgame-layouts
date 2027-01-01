import { Icon } from "./Icon.tsx";
import { useEffect, useState } from "react";
import type { Work } from "./catalog.ts";
import { parseGames, requestShelf, shelf, ShelfError } from "./shelf.ts";

export function ShelfPanel({ onLoad }: { onLoad: (games: Work[]) => void }) {
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("読み込み中…");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(true);
    setStatus(revision === 0 ? "読み込み中…" : "更新中…");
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
        } else setStatus(navigator.onLine ? "取得失敗・再読込してください" : "オフライン");
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [revision, onLoad]);
  return (
    <div className="shelf">
      <a href={shelf} target="_blank" rel="noopener noreferrer">
        Shelf <Icon name="external" />
      </a>
      <span role="status">{status}</span>
      <button type="button" disabled={busy} onClick={() => setRevision((n) => n + 1)}>
        再読込
      </button>
    </div>
  );
}
