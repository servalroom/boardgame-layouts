import { useEffect, useState } from "react";
import { displayAt } from "./director.ts";
import type { ScreenState } from "./session.ts";

export function Screen({ state }: { state: ScreenState }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      // 別々の時刻に開いた画面でも次の秒境界で描画を揃える。
      timer = window.setTimeout(tick, 1000 - (current % 1000));
    };
    tick();
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", tick);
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
