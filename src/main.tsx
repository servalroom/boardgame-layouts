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
          <h2>プレビュー</h2>
          <Screen state={state} />
        </section>
        <section className="panel">
          <h2>会場の設定</h2>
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
          <p>当日の終了時刻を設定すると、テレビに残り時間を表示します。</p>
        </section>
      </div>
    </main>
  );
}

const tv = new URLSearchParams(location.search).get("tv");
const root = document.getElementById("root");
if (root) createRoot(root).render(tv ? <Television id={tv} /> : <Controls />);
