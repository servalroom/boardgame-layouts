import { Icon } from "./Icon.tsx";
import { createContext, useContext } from "react";
import { timestamp, type Playback } from "./music.ts";

export const PlaybackContext = createContext<Playback | null>(null);

export function Track() {
  const track = useContext(PlaybackContext);
  if (!track) return null;
  return (
    <div className="track">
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
