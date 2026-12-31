import { useRef, useState, useEffect } from "react";
import { readTitle, playback, type Playback } from "./music.ts";

export function Player({ onChange }: { onChange: (track: Playback | null) => void }) {
  const element = useRef<HTMLAudioElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const title = useRef("");
  const source = useRef("");
  useEffect(() => () => URL.revokeObjectURL(source.current), []);

  function update(audio: HTMLAudioElement) {
    setPlaying(!audio.paused);
    if (title.current) onChange(playback(title.current, audio));
  }
  async function play(audio: HTMLAudioElement) {
    try {
      await audio.play();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError("再生できません。別の音源を選ぶか、次の曲に進んでください。");
    }
  }
  function load(list: File[], position: number, start: boolean) {
    const audio = element.current;
    if (!audio) return;
    audio.pause();
    URL.revokeObjectURL(source.current);
    source.current = "";
    setIndex(position);
    setError("");
    const file = list[position];
    if (!file) {
      title.current = "";
      audio.removeAttribute("src");
      audio.load();
      onChange(null);
      return;
    }
    const url = URL.createObjectURL(file);
    source.current = url;
    title.current = "";
    onChange(null);
    audio.src = url;
    readTitle(file).then((value) => {
      if (source.current !== url) return;
      title.current = value;
      update(audio);
    });
    if (start) void play(audio);
  }
  function next(start: boolean) {
    load(files, (index + 1) % files.length, start);
  }
  return (
    <section className="panel music">
      {/* biome-ignore lint/a11y/useMediaCaption: 幹事が選択したローカル BGM の再生専用 */}
      <audio
        ref={element}
        onPlay={(e) => update(e.currentTarget)}
        onPause={(e) => update(e.currentTarget)}
        onTimeUpdate={(e) => update(e.currentTarget)}
        onDurationChange={(e) => update(e.currentTarget)}
        onEnded={() => next(true)}
        onError={() => {
          if (files.length) setError("この音源は再生できません。");
        }}
      />
      <div className="row">
        <h2>BGM</h2>
        <label className="choose">
          音源を選択
          <input
            type="file"
            accept=".mp3,.wav"
            multiple
            onChange={(e) => {
              const list = Array.from(e.currentTarget.files ?? []).filter((f) => /\.(mp3|wav)$/i.test(f.name));
              e.currentTarget.value = "";
              if (!list.length) {
                setError("MP3 または WAV を選択してください。");
                return;
              }
              setFiles(list);
              load(list, 0, false);
            }}
          />
        </label>
        {files.length > 0 && (
          <>
            <span>
              {index + 1} / {files.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setFiles([]);
                load([], 0, false);
              }}
            >
              解除
            </button>
          </>
        )}
      </div>
      {!files.length ? <p>MP3・WAV を複数選択できます。操作画面を再読み込みしたら音源を選び直してください。</p> : null}
      <div className="row" hidden={!files.length}>
        <button
          className="play"
          type="button"
          onClick={() => {
            const audio = element.current;
            if (!audio) return;
            if (audio.paused) void play(audio);
            else audio.pause();
          }}
        >
          {playing ? "一時停止" : "再生"}
        </button>
        <button type="button" onClick={() => next(playing)}>
          次の曲
        </button>
        <select
          aria-label="繰り返し"
          onChange={(e) => {
            if (element.current) element.current.loop = e.target.value === "one";
          }}
        >
          <option value="all">全曲リピート</option>
          <option value="one">1曲リピート</option>
        </select>
        <label>
          音量
          <input
            type="range"
            defaultValue="100"
            onChange={(e) => {
              if (element.current) element.current.volume = e.target.valueAsNumber / 100;
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            onChange={(e) => {
              if (element.current) element.current.muted = e.target.checked;
            }}
          />
          消音
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
