import { QRCodeSVG } from "qrcode.react";
import { type scorePage, countPoints, type Match } from "./watch.ts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function Scoreboard({
  match,
  scores,
  join,
  cover,
}: {
  match: Match;
  scores: ReturnType<typeof scorePage>;
  join?: string;
  cover?: string;
}) {
  const { players, page, pages, podium, category } = scores;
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
      {category && (
        <h3 className="score-category">
          <span className="category-count">
            {category.index + 1} / {category.count}
          </span>
          {category.name}
        </h3>
      )}
      {podium ? (
        <section className="podium">
          <h3>おめでとう！</h3>
          <div className="winners" data-count={players.length}>
            {players.map((player) => (
              <div key={player.seat} className="champion">
                <Avatar player={player} />
                <b>{player.displayName}</b>
                <strong>{player.points !== null && player.points / 100} 点</strong>
              </div>
            ))}
          </div>
        </section>
      ) : (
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
            <div className="scores" data-stacked={!!category && players.length <= 4}>
              {players.map((player, index) => (
                <Score key={player.seat} player={player} index={index} />
              ))}
            </div>
          )}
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

type Row = ReturnType<typeof scorePage>["players"][number];
function Avatar({ player }: { player: Row }) {
  const { displayName: name, avatarUrl } = player;
  return (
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
  );
}

function Points({ points }: { points: number }) {
  const [value, setValue] = useState(points);
  const current = useRef(points);
  useLayoutEffect(() => {
    const from = current.current;
    if (from === points) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = points;
      setValue(points);
      return;
    }
    const start = performance.now();
    let frame: number;
    function tick(now: number) {
      const progress = Math.max(0, (now - start) / 480);
      current.current = countPoints(from, points, progress);
      setValue(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [points]);
  return <>{value / 100} 点</>;
}

function Score({ player, index }: { player: Row; index: number }) {
  const { displayName: name, points, ready, winner, delta } = player;
  const row = useRef<HTMLDivElement>(null);
  const last = useRef({ index, name });
  const remaining = useRef({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const before = last.current;
    const { x, y } = remaining.current;
    remaining.current = { x: 0, y: 0 };
    last.current = { index, name };
    const el = row.current;
    if (
      !el ||
      before.index === index ||
      before.name !== name ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // DOM の並べ替えで初登場時のアニメーションが再開するのを防ぐ。
    el.style.animationName = "none";
    // 直前の枠を現在の画面幅で測り、移動途中の残りを加える。
    const slot = el.parentElement?.children[before.index];
    if (!(slot instanceof HTMLElement)) return;
    const dx = slot.offsetLeft - el.offsetLeft + x,
      dy = slot.offsetTop - el.offsetTop + y;
    const move = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
      duration: 480,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => {
      // 次の並び替えに、イージング適用後の残りの移動量を引き継ぐ。
      const progress = move.effect?.getComputedTiming().progress ?? 1;
      remaining.current = { x: dx * (1 - progress), y: dy * (1 - progress) };
      move.cancel();
    };
  }, [index, name]);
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
      [
        { zIndex: 1, backgroundColor: "#eef3ff" },
        { zIndex: 1, backgroundColor: "#d8e5ff" },
        { zIndex: 1, backgroundColor: "#eef3ff" },
      ],
      { duration: 580, easing: "ease-in-out" },
    );
    return () => pulse?.cancel();
  }, [name, points]);
  return (
    <div ref={row} className="score" data-winner={winner} style={{ animationDelay: `${60 + index * 75}ms` }}>
      <Avatar player={player} />
      {winner && <strong>勝者</strong>}
      <b title={name}>{name}</b>
      {delta !== null && (
        <div className="score-delta" data-negative={delta < 0} data-long={String(delta / 100).length > 7}>
          {delta > 0 ? "+" : ""}
          {delta / 100}
        </div>
      )}
      <span className={points !== null && String(points / 100).length > 7 ? "ready large-score" : ready ? "ready" : ""}>
        {delta !== null && <small>累計 </small>}
        {points !== null ? <Points key={name} points={points} /> : ready ? "入力済み" : "未入力"}
      </span>
    </div>
  );
}
