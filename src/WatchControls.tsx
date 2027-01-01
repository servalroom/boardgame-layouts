import { listenForWatchRequests } from "./venue.ts";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { requestShelf, ShelfError } from "./shelf.ts";
import { followMatch, resultRemaining, rooms, type Room, type Watch } from "./watch.ts";
import type { Dispatch, SetStateAction } from "react";

function ResultLabel({ endedAt }: { endedAt: number }) {
  const [waiting, setWaiting] = useState(() => resultRemaining(endedAt, Date.now()) === 0);
  useEffect(() => {
    const delay = resultRemaining(endedAt, Date.now());
    const timer = window.setTimeout(() => setWaiting(true), delay);
    return () => window.clearTimeout(timer);
  }, [endedAt]);
  return waiting ? "再戦待ち" : "結果発表中";
}

export function WatchControls({
  watch,
  setWatch,
}: {
  watch: Watch | null;
  setWatch: Dispatch<SetStateAction<Watch | null>>;
}) {
  const [choices, setChoices] = useState<Room[]>([]);
  const [target, setTarget] = useState<Room | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const listener = useRef<ReturnType<typeof listenForWatchRequests> | null>(null);
  const listing = useRef<AbortController | null>(null);
  function start(selected: Room) {
    listener.current?.cancel();
    if (target?.roomId === selected.roomId && target.matchId === selected.matchId) return;
    listing.current?.abort();
    setLoading(false);
    setStatus("");
    setChoices([]);
    setTarget(selected);
    setWatch({ snapshot: null, showQR: true });
  }
  const receive = useEffectEvent(start);
  useEffect(() => {
    const subscription = listenForWatchRequests(receive);
    listener.current = subscription;
    return () => {
      listing.current?.abort();
      subscription.stop();
    };
  }, []);
  async function list() {
    const controller = new AbortController();
    listing.current = controller;
    setLoading(true);
    setChoices([]);
    setStatus("");
    try {
      const data = rooms.parse(await requestShelf("/rooms", controller.signal));
      if (controller.signal.aborted) return;
      setChoices(data);
      if (!data.length) setStatus("観戦できる対戦はありません");
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatus(
        error instanceof ShelfError && error.status === 401
          ? "Shelf にログインしてください"
          : "対戦を取得できませんでした",
      );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    if (!target) return;
    return followMatch(
      target,
      (snapshot) => setWatch((previous) => previous && { ...previous, snapshot }),
      (message) => {
        setTarget(null);
        setWatch(null);
        setStatus(message);
      },
      (next) => {
        setWatch((previous) => previous && { ...previous, snapshot: null });
        setTarget(next);
      },
    );
  }, [target, setWatch]);

  const current = watch?.snapshot?.match;
  const label = !current ? (
    "接続を確認中…"
  ) : current.endedAt ? (
    <ResultLabel key={current.endedAt} endedAt={current.endedAt} />
  ) : (
    "観戦中"
  );
  return (
    <div className="watch-controls">
      {watch ? (
        <>
          <div className="row">
            <b>{label}</b>
            <button
              type="button"
              onClick={() => {
                listener.current?.cancel();
                setTarget(null);
                setWatch(null);
              }}
            >
              観戦を終了
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={watch.showQR}
              onChange={(e) => setWatch({ ...watch, showQR: e.target.checked })}
            />
            参加用 QR を表示
          </label>
        </>
      ) : (
        <>
          <button type="button" disabled={loading} onClick={list}>
            {loading ? "取得中…" : choices.length ? "対戦を再取得" : "観戦する対戦を選ぶ"}
          </button>
          {choices.length > 0 && (
            <label>
              観戦する対戦
              <select
                defaultValue=""
                onChange={(e) => {
                  const selected = choices.find((item) => item.matchId === e.target.value);
                  if (!selected) return;
                  start(selected);
                }}
              >
                <option value="" disabled>
                  対戦を選択
                </option>
                {choices.map((item) => (
                  <option key={item.matchId} value={item.matchId}>
                    {item.roomName} / {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {status && <p role="status">{status}</p>}
        </>
      )}
    </div>
  );
}
