import { useEffect, useState } from "react";
import { displayAt } from "./director.ts";
import type { ScreenState } from "./session.ts";

export function Screen({ state }: { state: ScreenState }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const { clock, remainingMinutes } = displayAt(state.director, [], now);
  return (
    <div className="frame">
      <div className="screen">
        <header>
          <span className="die" aria-hidden="true"></span>
          さーばるボドゲ部
        </header>
        <div className="center">
          <time>{clock}</time>
          {remainingMinutes !== null && (
            <aside>
              残り
              <div>
                <strong>{remainingMinutes}</strong> 分
              </div>
            </aside>
          )}
        </div>
        <footer />
      </div>
    </div>
  );
}
