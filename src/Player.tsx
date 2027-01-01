import { playTestTone } from "./soundCheck.ts";
import { audioPreferences } from "./preferences.ts";
import { PlaybackContext } from "./Track.tsx";
import { useRef, useState, useEffect, useContext } from "react";
import {
  audioAccept,
  audioFormats,
  audioFiles,
  adjacentTrack,
  timestamp,
  readTitle,
  playback,
  type Playback,
} from "./music.ts";

export function Player({ onChange }: { onChange: (track: Playback | null) => void }) {
  const track = useContext(PlaybackContext);
  const [dragging, setDragging] = useState(false);
  const [settings, setSettings] = useState(() => audioPreferences.load());
  const { volume, repeat } = settings;
  const element = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (element.current) element.current.volume = settings.volume / 100;
    audioPreferences.save(settings);
  }, [settings]);
  const [files, setFiles] = useState<File[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const [testFailed, setTestFailed] = useState(false);
  const title = useRef("");
  const lastPlayed = useRef<File | null>(null);
  const startedAt = useRef<number | null>(null);
  const source = useRef("");
  useEffect(() => () => URL.revokeObjectURL(source.current), []);

  function update(audio: HTMLAudioElement) {
    setPlaying(!audio.paused);
    if (audio.paused) startedAt.current = null;
    if (title.current) onChange(playback(title.current, audio, startedAt.current));
  }
  async function checkSound() {
    if (!element.current || playing || testing) return;
    setTesting(true);
    setTestFailed(false);
    try {
      await playTestTone(element.current);
    } catch {
      setTestFailed(true);
    } finally {
      setTesting(false);
    }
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
    startedAt.current = null;
    URL.revokeObjectURL(source.current);
    source.current = "";
    setIndex(position);
    setError("");
    const file = list[position];
    if (!file) {
      lastPlayed.current = null;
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
  function choose(input: FileList) {
    const list = audioFiles(input);
    if (!list.length) return setError(`${audioFormats} のいずれかを選択してください。`);
    setFiles(list);
    load(list, 0, false);
  }
  function move(step: 1 | -1, start = playing) {
    load(files, adjacentTrack(index, files.length, step), start);
  }
  return (
    <section
      aria-label="BGM"
      className="panel music"
      data-dragging={dragging}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        choose(e.dataTransfer.files);
      }}
    >
      {/* biome-ignore lint/a11y/useMediaCaption: 幹事が選択したローカル BGM の再生専用 */}
      <audio
        loop={repeat === "one"}
        ref={element}
        onPlay={(e) => update(e.currentTarget)}
        onPlaying={(e) => {
          const audio = e.currentTarget;
          const file = files[index];
          if (!file || audio.paused || audio.currentSrc !== source.current || lastPlayed.current === file) return;
          lastPlayed.current = file;
          startedAt.current = Date.now();
          update(audio);
        }}
        onPause={(e) => update(e.currentTarget)}
        onTimeUpdate={(e) => update(e.currentTarget)}
        onDurationChange={(e) => update(e.currentTarget)}
        onEnded={() => move(1, true)}
        onError={() => {
          if (files.length) setError("この音源は再生できません。");
        }}
      />
      <div className="row">
        <h2>BGM</h2>
        {files.length > 0 && (
          <>
            <span>
              {index + 1} / {files.length}
            </span>
            <b className="track-title">{track?.title ?? files[index]?.name}</b>
          </>
        )}
        <label className="choose">
          音源を選択
          <input
            type="file"
            accept={audioAccept}
            multiple
            onChange={(e) => {
              if (e.currentTarget.files?.length) choose(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
        </label>
        {!files.length && <span className="drop-hint">{audioFormats} をドロップ</span>}
        {files.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFiles([]);
              load([], 0, false);
            }}
          >
            解除
          </button>
        )}
        <button
          type="button"
          className="sound-check"
          title={playing ? "BGM を一時停止するとテストできます" : "短いテスト音を鳴らす"}
          disabled={playing || testing}
          onClick={checkSound}
        >
          {testing ? "テスト中" : "テスト音"}
        </button>
      </div>
      {!files.length ? <p>複数選択できます。操作画面を再読み込みしたら音源を選び直してください。</p> : null}
      {files.length > 0 && (
        <div className="row seek">
          {timestamp(track?.elapsed ?? 0)}
          <input
            type="range"
            aria-label="再生位置"
            min={0}
            max={track?.duration || 1}
            value={track?.elapsed ?? 0}
            disabled={!track?.duration}
            onChange={(e) => {
              const audio = element.current;
              if (audio && Number.isFinite(audio.duration)) {
                audio.currentTime = e.currentTarget.valueAsNumber;
                update(audio);
              }
            }}
          />
          {timestamp(track?.duration ?? 0)}
        </div>
      )}
      <div className="row" hidden={!files.length}>
        <button type="button" onClick={() => move(-1)}>
          前の曲
        </button>
        <button
          className="play"
          disabled={testing}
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
        <button type="button" onClick={() => move(1)}>
          次の曲
        </button>
        <select
          aria-label="繰り返し"
          value={repeat}
          onChange={(e) => setSettings({ volume, repeat: e.target.value === "one" ? "one" : "all" })}
        >
          <option value="all">全曲リピート</option>
          <option value="one">1曲リピート</option>
        </select>
        <label>
          音量
          <input
            type="range"
            value={volume}
            onChange={(e) => {
              setSettings({ volume: e.target.valueAsNumber, repeat });
            }}
          />
          {volume}%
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
      {testFailed && (
        <p role="alert">テスト音を再生できません。端末の出力先とブラウザの音声設定を確認し、もう一度お試しください。</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
