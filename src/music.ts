export type Playback = { title: string; elapsed: number; duration: number; playing: boolean; startedAt: number | null };

export function playback(
  title: string,
  audio: Pick<HTMLAudioElement, "duration" | "currentTime" | "paused">,
  startedAt: number | null,
): Playback {
  return {
    title,
    startedAt,
    elapsed: Math.floor(audio.currentTime),
    duration: Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0,
    playing: !audio.paused,
  };
}

export function createTitleTimer(connectedAt: number) {
  // 観戦を早く終了しても、勝者発表で抑止した曲は紹介し直さない。
  let suppressedAt: number | null = null;
  return (startedAt: number | null, now: number, quietUntil: number) => {
    if (startedAt === null || startedAt <= connectedAt || startedAt > now) return 0;
    if (startedAt < quietUntil) suppressedAt = startedAt;
    if (startedAt === suppressedAt) return 0;
    return Math.max(0, startedAt + 4000 - now);
  };
}

export function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const extensions = [".mp3", ".wav", ".m4a"];
export const audioAccept = extensions.join(",");
export const audioFormats = extensions.map((ext) => ext.slice(1).toUpperCase()).join("・");

function audioExtension(name: string) {
  const lower = name.toLowerCase();
  return extensions.find((ext) => lower.endsWith(ext));
}

export async function readTitle(file: File) {
  try {
    const { parseBlob } = await import("music-metadata");
    const tag = await parseBlob(file, { skipCovers: true });
    if (tag.common.title?.trim()) return tag.common.title.trim();
  } catch {
    // タグが壊れていてもブラウザで再生できる場合がある。
  }
  const ext = audioExtension(file.name);
  return ext ? file.name.slice(0, -ext.length) : file.name;
}

export function audioFiles(files: FileList | File[]) {
  return Array.from(files).filter((file) => audioExtension(file.name));
}

export function adjacentTrack(index: number, count: number, step: 1 | -1) {
  return (index + step + count) % count;
}
