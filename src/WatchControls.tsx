import { listenForWatchRequests } from "./venue.ts";
import { useEffect, useState, useRef, useEffectEvent } from "react";
import { requestShelf, ShelfError } from "./shelf.ts";
import { createRotation } from "./rotation.ts";
import { rooms, type Room, type Watch } from "./watch.ts";
import type { Dispatch, SetStateAction } from "react";

export function WatchControls({
  watch,
  setWatch,
}: {
  watch: Watch | null;
  setWatch: Dispatch<SetStateAction<Watch | null>>;
}) {
  const [choices, setChoices] = useState<Room[]>([]);
  const [status, setStatus] = useState("");
  const [info, setInfo] = useState<{ room: Room | null; count: number; waiting: boolean }>({
    room: null,
    count: 0,
    waiting: false,
  });
  const [rotation] = useState(() =>
    createRotation(({ watch, ...next }) => {
      setInfo(next);
      setWatch(watch);
    }, setStatus),
  );

  const [loading, setLoading] = useState(false);
  const listener = useRef<ReturnType<typeof listenForWatchRequests> | null>(null);
  const listing = useRef<AbortController | null>(null);
  function start(selected: Room) {
    listing.current?.abort();
    setLoading(false);
    setStatus("");
    setChoices([]);
    rotation.add(selected);
  }
  const receive = useEffectEvent(start);
  useEffect(() => {
    const subscription = listenForWatchRequests(receive);
    listener.current = subscription;
    return () => {
      listing.current?.abort();
      subscription.stop();
      rotation.stop();
    };
  }, [rotation]);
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
  const current = watch?.snapshot?.match;
  const label = info.waiting ? "再戦待ち" : !current ? "接続を確認中…" : current.endedAt ? "結果発表中" : "観戦中";
  return (
    <div className="watch-controls">
      {watch || info.waiting ? (
        <>
          <div className="row">
            <b>
              {label}
              {info.count > 1 && `（${info.count}卓）`}
            </b>
            <button
              type="button"
              onClick={() => {
                listener.current?.cancel();
                rotation.stop();
                setInfo({ room: null, count: 0, waiting: false });
                setWatch(null);
              }}
            >
              観戦を終了
            </button>
          </div>
          {info.count > 1 && <p>{info.room?.roomName}</p>}
          {watch && !current?.endedAt && (
            <label>
              <input
                type="checkbox"
                checked={watch.showQR}
                onChange={(e) => info.room && rotation.toggle(info.room.matchId, e.target.checked)}
              />
              参加用 QR を表示
            </label>
          )}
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
                  listener.current?.cancel();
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
