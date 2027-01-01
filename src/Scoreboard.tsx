import { QRCodeSVG } from "qrcode.react";
import { scoreRows, resultDuration, type Match } from "./watch.ts";
import { useEffect, useRef } from "react";

export function Scoreboard({ match, now, join, cover }: { match: Match; now: number; join?: string; cover?: string }) {
  const players = scoreRows(match);
  const size = join ? 4 : 8;
  const pages = Math.max(1, Math.ceil(players.length / size));
  const page = match.endedAt
    ? Math.min(pages - 1, Math.floor((Math.max(0, now - match.endedAt * 1000) * pages) / resultDuration))
    : Math.floor(now / 10000) % pages;
  return (
    <div className="scoreboard">
      <div className="board-heading">
        <div className="board-art">
          <span className="die" aria-hidden="true" />
          {cover && (
            <img
              key={cover}
              src={cover}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
        </div>
        <div>
          <div className="table-title">
            <span>
              {match.roomName}　/　第{match.gameRound}戦
            </span>
            <span>
              {match.low ? "低い方が勝ち" : "高い方が勝ち"}　
              {match.endedAt ? "結果発表" : match.live ? "リアルタイム" : "最後に公開"}
            </span>
          </div>
          <h2>{match.title}</h2>
        </div>
      </div>
      <div className="board-content">
        {join && (
          <div className="join">
            <QRCodeSVG value={join} marginSize={4} size={512} title="卓に参加" />
            スマホでこの卓に参加<small>Discord ログインが必要です</small>
          </div>
        )}
        {!players.length ? (
          <div className="waiting">参加者を待っています</div>
        ) : (
          <div className="scores">
            {players.slice(page * size, (page + 1) * size).map((player, index) => (
              <Score key={player.seat} player={player} index={index} />
            ))}
          </div>
        )}
      </div>
      {pages > 1 && (
        <div className="pages">
          {page + 1} / {pages}
        </div>
      )}
    </div>
  );
}

function Score({ player, index }: { player: ReturnType<typeof scoreRows>[number]; index: number }) {
  const { displayName: name, points, ready, avatarUrl, winner } = player;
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
    <div ref={row} className="score" data-winner={winner} style={{ animationDelay: `${60 + index * 75}ms` }}>
      <div className="avatar">
        {Array.from(name)[0]}
        {avatarUrl && (
          <img
            key={avatarUrl}
            src={avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        )}
      </div>
      {winner && <strong>勝者</strong>}
      <b title={name}>{name}</b>
      <span className={points !== null && String(points / 100).length > 7 ? "ready large-score" : ready ? "ready" : ""}>
        {points !== null ? `${points / 100} 点` : ready ? "入力済み" : "未入力"}
      </span>
    </div>
  );
}
