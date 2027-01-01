import { useEffect, useRef } from "react";
import type { Match } from "./watch.ts";
const pieces = Array.from({ length: 64 }, (_, i) => i);
const colors = ["#f59e0b", "#a78bfa", "#34d399", "#fb7185", "#38bdf8"];

export function Confetti({ match, watching, podium }: { match: Match | null; watching: boolean; podium: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const previous = useRef<string | null>(null);
  const armed = useRef(false);
  const id = match?.matchId;
  const ended = match?.endedAt;
  useEffect(() => {
    if (!watching) previous.current = null;
    // 発表時にソケットが閉じても、再取得まで観戦していた対戦を覚えておく。
    if (!id) return;
    // 中継中に別卓の発表へ切り替わった場合も対象にする。初回接続で届いた結果は再演しない。
    if (previous.current !== id) armed.current = previous.current !== null;
    previous.current = id;
    if (!ended) armed.current = true;
    if (!podium || !armed.current) return;
    armed.current = false;
    if (!holder.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = Array.from(holder.current.children, (node, i) => {
      const x = (i % 2 === 0 ? 1 : -1) * (15 + (i % 17) * 2.5);
      return node.animate(
        [
          { transform: "translate(0,0)", opacity: 1 },
          { transform: `translate(${x * 0.6}cqw,-${10 + (i % 14)}cqw) rotate(180deg)`, opacity: 1, offset: 0.38 },
          { transform: `translate(${x}cqw,28cqw) rotate(540deg)`, opacity: 0 },
        ],
        { duration: 1700 + (i % 10) * 90, delay: (i % 8) * 25, easing: "ease-out" },
      );
    });
    return () => {
      for (const animation of animations) animation.cancel();
    };
  }, [id, ended, watching, podium]);
  if (!podium) return null;
  return (
    <div ref={holder} className="confetti" aria-hidden="true">
      {pieces.map((i) => (
        <i key={i} style={{ backgroundColor: colors[i % colors.length] }} />
      ))}
    </div>
  );
}
