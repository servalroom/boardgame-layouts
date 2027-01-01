export type Playback = { title: string; elapsed: number; duration: number; playing: boolean };

export function playback(
  title: string,
  audio: Pick<HTMLAudioElement, "duration" | "currentTime" | "paused">,
): Playback {
  return {
    title,
    elapsed: Math.floor(audio.currentTime),
    duration: Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0,
    playing: !audio.paused,
  };
}

export function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export async function readTitle(file: File) {
  try {
    const { parseBlob } = await import("music-metadata");
    const tag = await parseBlob(file, { skipCovers: true });
    if (tag.common.title?.trim()) return tag.common.title.trim();
  } catch {
    // タグが壊れていてもブラウザで再生できる場合がある。
  }
  return file.name.replace(/\.(mp3|wav)$/i, "");
}

export function audioFiles(files: FileList | File[]) {
  return Array.from(files).filter((file) => /\.(mp3|wav)$/i.test(file.name));
}

export function adjacentTrack(index: number, count: number, step: 1 | -1) {
  return (index + step + count) % count;
}
