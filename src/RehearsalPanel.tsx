import { useEffect, useState } from "react";
import { japanTime } from "./director.ts";
import { changeRate, rehearsalNow, startRehearsal, type Rehearsal } from "./rehearsal.ts";

function Readout({ run }: { run: Rehearsal }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!run.rate) return;
    const timer = window.setInterval(() => setNow(Date.now()), Math.max(100, 1000 / run.rate));
    return () => window.clearInterval(timer);
  }, [run]);
  return (
    <b>
      {japanTime(rehearsalNow(run, now)).slice(11, 19)} {run.rate ? `${run.rate}倍` : "一時停止中"}
    </b>
  );
}

type Props = {
  run?: Rehearsal;
  watching: boolean;
  onChange: (run?: Rehearsal) => void;
};

export default function RehearsalPanel({ run, watching, onChange }: Props) {
  return (
    <details className="panel" style={{ padding: 12, marginBottom: 12 }}>
      <summary style={{ cursor: "pointer" }}>
        自動表示のリハーサル（開発用） {run && <Readout run={run} />} {watching && "観戦中は実時刻を表示"}
      </summary>
      <form
        aria-label="リハーサル"
        style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginTop: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          onChange(startRehearsal(Date.now(), String(data.get("start")), String(data.get("end"))));
        }}
      >
        <label>
          開始（日本時間）
          <input name="start" type="time" required step="1" defaultValue="17:59:55" />
        </label>
        <label>
          終了（日本時間）
          <input name="end" type="time" defaultValue="19:30" />
        </label>
        <button type="submit">時刻を適用</button>
        {run && (
          <>
            {[0, 1, 10, 60].map((rate) => (
              <button
                type="button"
                key={rate}
                aria-pressed={run.rate === rate}
                onClick={() => onChange(changeRate(run, Date.now(), rate))}
              >
                {rate ? `${rate}倍` : "一時停止"}
              </button>
            ))}
            <button type="button" onClick={() => onChange()}>
              実時刻に戻す
            </button>
          </>
        )}
      </form>
    </details>
  );
}
