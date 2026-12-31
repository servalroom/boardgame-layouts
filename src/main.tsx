import { samples } from "./samples.ts";
import type { Mode } from "./director.ts";
import type { ScreenState } from "./session.ts";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { restoreControls, saveEndTime } from "./endTime.ts";
import { endOfSession, japanTime } from "./director.ts";
import { Screen } from "./Screen.tsx";
import { broadcast, subscribe, initialState } from "./session.ts";
import "./style.css";

function Television({ id }: { id: string }) {
  const [state, setState] = useState(() => initialState(Date.now()));
  const [full, setFull] = useState(false);
  useEffect(() => {
    const channel = new BroadcastChannel(id);
    subscribe(channel, setState);
    const refresh = () => channel.postMessage("ready");
    const change = () => setFull(Boolean(document.fullscreenElement));
    window.addEventListener("pageshow", refresh);
    document.addEventListener("fullscreenchange", change);
    return () => {
      channel.close();
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("fullscreenchange", change);
    };
  }, [id]);
  return (
    <main className="television">
      <Screen state={state} />
      {!full && (
        <button type="button" onClick={() => document.documentElement.requestFullscreen()}>
          全画面にする
        </button>
      )}
    </main>
  );
}

function Controls() {
  const [id] = useState(() => {
    const value = sessionStorage.getItem("channel") ?? crypto.randomUUID();
    sessionStorage.setItem("channel", value);
    return value;
  });
  const [state, setState] = useState(() => restoreControls(sessionStorage, Date.now()));
  const [channel] = useState(() => new BroadcastChannel(id));
  useEffect(() => () => channel.close(), [channel]);
  useEffect(() => broadcast(channel, state), [channel, state]);
  return (
    <main className="controls">
      <div className="bar">
        <h1>
          <span className="die" aria-hidden="true"></span>
          Boardgame Layouts
        </h1>
        <a href={`?tv=${id}`} target="venueTV" rel="noopener">
          テレビ画面を開く ↗
        </a>
      </div>
      <div className="workspace">
        <section>
          <Screen state={state} />
        </section>
        <section className="panel">
          <label>
            表示モード
            <select
              value={state.director.mode}
              onChange={(e) =>
                setState({
                  ...state,
                  director: { ...state.director, mode: e.target.value as Mode, modeStartedAt: Date.now() },
                })
              }
            >
              <option value="auto">自動</option>
              <option value="showcase">作品紹介</option>
              <option value="clock">大時計</option>
              <option value="suggestions">あと一戦</option>
            </select>
          </label>
          <label>
            時計
            <select
              value={state.digits}
              onChange={(e) => setState({ ...state, digits: e.target.value as ScreenState["digits"] })}
            >
              <option value="flip">フリップ</option>
              <option value="bold">太字</option>
            </select>
          </label>
          <label>
            背景
            <select
              value={state.background}
              onChange={(e) => setState({ ...state, background: e.target.value as ScreenState["background"] })}
            >
              <option value="white">白地</option>
              <option value="scenery">時間帯の風景</option>
              <option value="covers">箱絵</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.games === samples}
              onChange={(e) => setState({ ...state, games: e.target.checked ? samples : [] })}
            />
            架空の作品で試す
          </label>
          <label>
            終了時刻（日本時間）
            <input
              type="time"
              defaultValue={state.director.endsAt === null ? "" : japanTime(state.director.endsAt).slice(11, 16)}
              onChange={(e) => {
                const endsAt = endOfSession(Date.now(), e.currentTarget.value);
                saveEndTime(sessionStorage, endsAt);
                setState({ ...state, director: { ...state.director, endsAt } });
              }}
            />
          </label>
        </section>
      </div>
    </main>
  );
}

const tv = new URLSearchParams(location.search).get("tv");
const root = document.getElementById("root");
if (root) createRoot(root).render(tv ? <Television id={tv} /> : <Controls />);
