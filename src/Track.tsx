import { Icon } from "./Icon.tsx";
import { createContext, useContext, useState, useEffect } from "react";
import { timestamp, createTitleTimer, type Playback } from "./music.ts";

export const PlaybackContext = createContext<Playback | null>(null);

export function Track({ quietUntil }: { quietUntil: number }) {
  const track = useContext(PlaybackContext);
  const [titleDuration] = useState(() => createTitleTimer(Date.now()));
  const [highlight, setHighlight] = useState(false);
  const startedAt = track?.startedAt ?? null;
  useEffect(() => {
    const duration = titleDuration(startedAt, Date.now(), quietUntil);
    setHighlight(duration > 0);
    if (duration === 0) return;
    const timer = window.setTimeout(() => setHighlight(false), duration);
    return () => window.clearTimeout(timer);
  }, [startedAt, titleDuration, quietUntil]);
  if (!track) return null;
  return (
    <div className="track" data-highlight={highlight}>
      <div>
        <span aria-hidden="true">
          <Icon name={track.playing ? "note" : "pause"} />
        </span>
        <b>{track.title}</b>
        <small>
          {timestamp(track.elapsed)} / {timestamp(track.duration)}
        </small>
      </div>
      <progress aria-label="再生位置" value={track.elapsed} max={track.duration || 1} />
    </div>
  );
}
