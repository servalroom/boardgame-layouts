import { modes, shortcut } from "./modes.ts";
import { DisplayLink, FullscreenTools } from "./DisplayTools.tsx";
import { reportDisplay } from "./displaySession.ts";
import type { SetStateAction } from "react";
import type { Watch } from "./watch.ts";
import { WatchControls } from "./WatchControls.tsx";
import { PlaybackContext } from "./Track.tsx";
import { Player } from "./Player.tsx";
import type { Playback } from "./music.ts";
import { ShelfPanel } from "./ShelfPanel.tsx";
import type { Work } from "./catalog.ts";
import type { Mode } from "./director.ts";
import type { ScreenState } from "./session.ts";
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { displayPreferences } from "./preferences.ts";
import { restoreControls, saveEndTime } from "./endTime.ts";
import { endOfSession, japanTime } from "./director.ts";
import { Screen } from "./Screen.tsx";
import { broadcast, subscribe, initialState, maxInset } from "./session.ts";
import "@fontsource/noto-sans-jp/400.css";
import "@fontsource/noto-sans-jp/700.css";
import "./style.css";

function Television({ id }: { id: string }) {
  const [track, setTrack] = useState<Playback | null>(null);
  const [state, setState] = useState(() => initialState(Date.now()));
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  useEffect(() => reportDisplay(id), [id]);
  useEffect(() => {
    let timer: number;
    const show = () => {
      window.clearTimeout(timer);
      setIdle(false);
      timer = window.setTimeout(() => setIdle(true), 3000);
    };
    show();
    window.addEventListener("pointermove", show);
    window.addEventListener("pointerdown", show);
    window.addEventListener("keydown", show);
    document.addEventListener("fullscreenchange", show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", show);
      window.removeEventListener("pointerdown", show);
      window.removeEventListener("keydown", show);
      document.removeEventListener("fullscreenchange", show);
    };
  }, []);
  useEffect(() => {
    const channel = new BroadcastChannel(id);
    subscribe<ScreenState>(channel, setState);
    const music = new BroadcastChannel(`${id}:music`);
    subscribe<Playback | null>(music, setTrack);
    const refresh = () => {
      channel.postMessage("ready");
      music.postMessage("ready");
    };
    const change = () => setFull(Boolean(document.fullscreenElement));
    window.addEventListener("pageshow", refresh);
    document.addEventListener("fullscreenchange", change);
    return () => {
      channel.close();
      music.close();
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("fullscreenchange", change);
    };
  }, [id]);
  return (
    <main className="television" data-idle={idle}>
      <PlaybackContext value={track}>
        <Screen state={state} />
      </PlaybackContext>
      {!full && <FullscreenTools />}
    </main>
  );
}

function Workspace({ track, children }: { track: Playback | null; children: ReactNode }) {
  return (
    <PlaybackContext value={track}>
      <div className="workspace">{children}</div>
    </PlaybackContext>
  );
}

const RehearsalPanel = import.meta.env.DEV ? lazy(() => import("./RehearsalPanel.tsx")) : null;

function Controls() {
  const [id] = useState(() => {
    const value = sessionStorage.getItem("channel") ?? crypto.randomUUID();
    sessionStorage.setItem("channel", value);
    return value;
  });
  const [state, setState] = useState(() => ({
    ...restoreControls(sessionStorage, Date.now()),
    ...displayPreferences.load(),
  }));
  const { background, inset } = state;
  useEffect(() => displayPreferences.save({ background, inset }), [background, inset]);
  const setCatalog = useCallback((games: Work[]) => setState((previous) => ({ ...previous, games })), []);
  const [channel] = useState(() => new BroadcastChannel(id));
  useEffect(() => () => channel.close(), [channel]);
  useEffect(() => broadcast(channel, state), [channel, state]);
  const [track, setTrack] = useState<Playback | null>(null);
  const setWatch = useCallback((update: SetStateAction<Watch | null>) => {
    setState((previous) => ({
      ...previous,
      watch: typeof update === "function" ? update(previous.watch) : update,
    }));
  }, []);
  const chooseMode = useCallback((mode: Mode) => {
    const modeStartedAt = Date.now();
    setState((previous) =>
      previous.watch || previous.director.mode === mode
        ? previous
        : { ...previous, director: { ...previous.director, mode, modeStartedAt } },
    );
  }, []);
  const displayed = state.rehearsal?.director ?? state.director;
  const [music] = useState(() => new BroadcastChannel(`${id}:music`));
  useEffect(() => () => music.close(), [music]);
  useEffect(() => broadcast(music, track), [music, track]);
  return (
    <main className="controls">
      <div className="bar">
        <h1>
          <span className="die" aria-hidden="true"></span>
          Layouts
        </h1>
        <DisplayLink id={id} />
      </div>
      {RehearsalPanel && (
        <Suspense fallback={null}>
          <RehearsalPanel
            run={state.rehearsal}
            watching={!!state.watch}
            onChange={(rehearsal) => setState((previous) => ({ ...previous, rehearsal }))}
          />
        </Suspense>
      )}
      <Workspace track={track}>
        <section>
          <Screen state={state} />
          <Player onChange={setTrack} />
        </section>
        <section className="panel settings">
          <fieldset className="modes" disabled={!!state.watch || !!state.rehearsal}>
            <legend>表示モード</legend>
            {modes.map(({ mode, name, key }) => (
              <button
                type="button"
                key={mode}
                aria-keyshortcuts={key}
                aria-pressed={displayed.mode === mode}
                onKeyDown={(event) => {
                  const next = shortcut(event.nativeEvent);
                  if (!next) return;
                  event.preventDefault();
                  chooseMode(next);
                  event.currentTarget
                    .closest("fieldset")
                    ?.querySelector<HTMLButtonElement>(`button[aria-keyshortcuts="${event.key}"]`)
                    ?.focus();
                }}
                onClick={() => chooseMode(mode)}
              >
                <kbd>{key}</kbd>
                {name}
              </button>
            ))}
          </fieldset>
          <label>
            終了時刻
            <input
              key={state.rehearsal ? `rehearsal-${displayed.endsAt}` : "real"}
              type="time"
              disabled={!!state.rehearsal}
              aria-label="終了時刻（日本時間）"
              title="日本時間"
              defaultValue={displayed.endsAt === null ? "" : japanTime(displayed.endsAt).slice(11, 16)}
              onChange={(e) => {
                const endsAt = endOfSession(Date.now(), e.currentTarget.value);
                saveEndTime(sessionStorage, endsAt);
                setState({ ...state, director: { ...state.director, endsAt } });
              }}
            />
          </label>
          <label>
            背景
            <select
              value={state.background}
              onChange={(e) => setState({ ...state, background: e.target.value as ScreenState["background"] })}
            >
              <option value="white">白地</option>
              <option value="scenery">時間帯の風景</option>
              <option value="covers">箱絵（横スクロール）</option>
              <option value="tone">箱絵の色</option>
            </select>
          </label>
          <label>
            画面の余白
            <select value={state.inset} onChange={(e) => setState({ ...state, inset: Number(e.target.value) })}>
              <option value="0">なし</option>
              {Array.from({ length: maxInset }, (_, i) => i + 1).map((percent) => (
                <option key={percent} value={percent}>
                  {percent}%
                </option>
              ))}
            </select>
          </label>
          <ShelfPanel onLoad={setCatalog} />
          <WatchControls watch={state.watch} setWatch={setWatch} />
        </section>
      </Workspace>
    </main>
  );
}

const tv = new URLSearchParams(location.search).get("tv");
document.title = `${tv ? "テレビ画面" : "操作画面"}｜${document.title}`;
const root = document.getElementById("root");
if (root) createRoot(root).render(tv ? <Television id={tv} /> : <Controls />);
