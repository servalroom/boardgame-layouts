import { useEffect, useRef } from "react";
import type { Match } from "./watch.ts";

export function Scoreboard({ match, now }: { match: Match; now: number }) {
  const players = match.players;
  const pages = Math.max(1, Math.ceil(players.length / 8));
  const page = Math.floor(now / 10000) % pages;
  return (
    <div className="scoreboard">
      <div className="table-title">
        <span>
          {match.roomName}　/　第{match.gameRound}戦
        </span>
        <span>
          {match.low ? "低い方が勝ち" : "高い方が勝ち"}　{match.live ? "リアルタイム" : "最後に公開"}
        </span>
      </div>
      <h2>{match.title}</h2>
      {players.length === 0 ? (
        <div className="waiting">参加者を待っています</div>
      ) : (
        <div className="scores">
          {players.slice(page * 8, page * 8 + 8).map((player, index) => {
            const seat = page * 8 + index + 1;
            const points = match.live ? match.players[seat - 1].points : null;
            return <Score key={seat} seat={seat} name={player.displayName} ready={player.ready} points={points} />;
          })}
        </div>
      )}
      {pages > 1 && (
        <div className="pages">
          {page + 1} / {pages}
        </div>
      )}
    </div>
  );
}

function Score({ seat, name, ready, points }: { seat: number; name: string; ready: boolean; points: number | null }) {
  const row = useRef<HTMLDivElement>(null);
  const previous = useRef({ name, points });
  useEffect(() => {
    const before = previous.current;
    previous.current = { name, points };
    if (
      points === null ||
      before.name !== name ||
      before.points === points ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const pulse = row.current?.animate(
      [{ backgroundColor: "#eef3ff" }, { backgroundColor: "#d8e5ff" }, { backgroundColor: "#eef3ff" }],
      { duration: 580, easing: "ease-in-out" },
    );
    return () => pulse?.cancel();
  }, [name, points]);
  return (
    <div ref={row} className="score" style={{ animationDelay: `${60 + ((seat - 1) % 8) * 75}ms` }}>
      <span>{seat}</span>
      <b>{name}</b>
      <span className={ready ? "ready" : ""}>
        {points !== null ? `${points / 100} 点` : ready ? "入力済み" : "未入力"}
      </span>
    </div>
  );
}
