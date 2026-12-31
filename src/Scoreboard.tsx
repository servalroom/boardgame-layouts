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
            return (
              <div key={seat} className="score">
                <span>{seat}</span>
                <b>{player.displayName}</b>
                <span className={player.ready ? "ready" : ""}>
                  {points !== null ? `${points / 100} 点` : player.ready ? "入力済み" : "未入力"}
                </span>
              </div>
            );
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
