import { rehearsalNow } from "./rehearsal.ts";
import { Confetti } from "./Confetti.tsx";
import { Icon } from "./Icon.tsx";
import { Scoreboard } from "./Scoreboard.tsx";
import { scorePage, resultOver, visibleMatch } from "./watch.ts";
import { gameLink, shelf } from "./shelf.ts";
import { Track } from "./Track.tsx";
import type { ScreenState } from "./session.ts";
import { QRCodeSVG } from "qrcode.react";
import { minuteTick, displayAt, nextTickDelay, remainingText } from "./director.ts";
import { addedToday, coverStrip, coverWarmth, displayTitle, duration, landscape, type Work } from "./catalog.ts";
import { memo, useEffect, useState, useLayoutEffect, useRef } from "react";

function Colon() {
  return (
    <b className="colon">
      <i>:</i>
    </b>
  );
}

function Clock({ clock, now }: { clock: string; now: number }) {
  const previous = useRef({ clock, now });
  const [from, setFrom] = useState("");
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { clock, now };
    if (before.clock === clock) return;
    const animate = minuteTick(before.now, now) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFrom(animate ? before.clock : "");
  }, [clock, now]);
  useLayoutEffect(() => {
    if (!from) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // 演出の途中で無効化すると animationend は発生しない。
    const clear = () => setFrom("");
    if (motion.matches) clear();
    motion.addEventListener("change", clear);
    return () => motion.removeEventListener("change", clear);
  }, [from]);

  function digit(i: number) {
    const old = from[i];
    const changing = old && old !== clock[i];
    return (
      <span className="digit">
        <span className="current">{clock[i]}</span>
        {changing && (
          <span
            className="turn"
            aria-hidden="true"
            onAnimationEnd={(e) => {
              if (e.animationName === "release-digit") setFrom("");
            }}
          >
            <span className="last">{old}</span>
            <span className="upper">{old}</span>
            <span className="lower">{clock[i]}</span>
          </span>
        )}
      </span>
    );
  }
  return (
    <time className="flip" dateTime={clock}>
      {digit(0)}
      {digit(1)}
      <Colon />
      {digit(3)}
      {digit(4)}
    </time>
  );
}
function GameTitle({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let disposed = false;
    function fit(node: HTMLHeadingElement) {
      // 操作画面とテレビで、それぞれ実際のフォントの折り返しを測る。
      node.style.fontSize = "";
      node.style.whiteSpace = "";
      if (!node.clientWidth) return;
      // 字形のはみ出しや端数は、行の欠落と区別する。
      const clipped = () =>
        node.scrollHeight > node.clientHeight + Number.parseFloat(getComputedStyle(node).lineHeight) * 0.2;
      for (const size of [4.2, 3.8, 3.4, 3, 2.7, 2.4]) {
        if (!clipped()) break;
        node.style.fontSize = `${size}cqw`;
      }
      if (clipped()) node.style.whiteSpace = "normal";
    }
    const observer = new ResizeObserver(() => fit(el));
    observer.observe(el.closest(".safe-area") ?? el);
    fit(el);
    void document.fonts.ready.then(() => {
      if (!disposed) fit(el);
    });
    return () => {
      disposed = true;
      observer.disconnect();
    };
  }, []);
  return <h2 ref={ref}>{displayTitle(title)}</h2>;
}
function Feature({ work, index, total, now }: { now: number; work: Work; index: number; total: number }) {
  const length = duration(work);
  return (
    <div className="center feature">
      <span className="box-art" aria-hidden="true">
        {work.cover && (
          <img
            key={work.cover}
            src={work.cover}
            alt=""
            hidden
            onLoad={(e) => {
              e.currentTarget.hidden = false;
            }}
          />
        )}
        <span className="die" />
      </span>
      <small>
        {index + 1} / {total}
      </small>
      <div>
        <GameTitle key={work.title} title={work.title} />
        <span className="feature-meta">
          {addedToday(work, now) && <b className="new-game">NEW</b>}
          {work.players && (
            <span>
              <Icon name="people" />
              {work.players}
            </span>
          )}
          {length && (
            <span>
              <Icon name="clock" />
              {length}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

const CoverBackground = memo(function CoverBackground({ games }: { games: Work[] }) {
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const covers = coverStrip(games, failed);
  if (!covers.length) return null;
  const moving = covers.length > 1;
  return (
    <div className="covers" aria-hidden="true">
      <div className="strip" data-moving={moving} style={{ animationDuration: `${covers.length * 25}s` }}>
        {(moving ? [...covers, ...covers] : covers).map((url, i) => (
          <img
            // biome-ignore lint/suspicious/noArrayIndexKey: 同じ箱絵の複製を列内の位置で区別する
            key={`${url}-${i}`}
            src={url}
            alt=""
            onError={() => setFailed((prev) => (prev.has(url) ? prev : new Set(prev).add(url)))}
          />
        ))}
      </div>
    </div>
  );
});

export const Screen = memo(function Screen({ state }: { state: ScreenState }) {
  const { games } = state;
  const [realTime, setRealTime] = useState(Date.now);
  // 再戦待ちでは購読を保ったまま仮想時刻に戻す。発表の終了判定には実時刻を使う。
  const match = visibleMatch(state.watch, realTime);
  const waiting = state.watch?.snapshot && resultOver(state.watch.snapshot.match, realTime);
  const watching = state.watch && !waiting;
  const rehearsal = import.meta.env.DEV && !watching ? state.rehearsal : undefined;
  const director = rehearsal?.director ?? state.director;
  const now = rehearsal ? rehearsalNow(rehearsal, realTime) : realTime;
  useLayoutEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const realNow = Date.now();
      const current = rehearsal ? rehearsalNow(rehearsal, realNow) : realNow;
      setRealTime(realNow);
      if (rehearsal?.rate === 0) return;
      // 別々の時刻に開いた画面でも次の秒境界で描画を揃える。
      const active = visibleMatch(state.watch, realNow);
      const pageDelay = active?.endedAt ? scorePage(active, realNow, false).nextDelay : Infinity;
      timer = window.setTimeout(
        tick,
        Math.min(pageDelay, Math.ceil(nextTickDelay(director, current) / (rehearsal?.rate ?? 1))),
      );
    };
    tick();
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [director, state.watch, rehearsal]);

  const background = watching ? "white" : state.background;
  const showQR = !!(watching && state.watch?.showQR && match && !match.endedAt);
  const largeQR = showQR && match && (!match.live || !match.players.length);
  const scores = match && scorePage(match, now, !!largeQR);
  const { clock, remainingMinutes, scene, colonOn, leaving } = displayAt(
    watching ? { ...director, mode: "clock", watchingMatchId: match?.matchId ?? null } : director,
    games,
    now,
  );
  const link = match
    ? { label: "卓に参加", url: `${shelf}/score/rooms/${match.roomId}` }
    : gameLink(scene, games, director.endsAt, now);
  const candidates =
    scene.kind === "suggestions" ? scene.gameIds.flatMap((id) => games.find((game) => game.id === id) ?? []) : [];
  const tone = background === "tone" && scene.kind === "showcase" ? games[scene.index].cover : undefined;
  const nextCover = scene.kind === "showcase" ? games[(scene.index + 1) % games.length].cover : undefined;
  useEffect(() => {
    if (!nextCover) return;
    const image = new Image();
    image.fetchPriority = "low";
    image.src = nextCover;
  }, [nextCover]);
  return (
    <div className="frame">
      <div
        style={
          background === "covers"
            ? { backgroundColor: `color-mix(in srgb, #fafbfd, #fff3e5 ${coverWarmth(clock) * 100}%)` }
            : undefined
        }
        data-watching={!!watching}
        data-late={remainingMinutes !== null && remainingMinutes <= 15}
        data-colon-on={colonOn}
        data-leaving={leaving}
        className={`screen ${background === "scenery" ? landscape(clock) : ""}`}
      >
        {background === "covers" && <CoverBackground games={games} />}
        {tone && (
          <img
            className="tone"
            key={tone}
            src={tone}
            alt=""
            hidden
            onLoad={(e) => {
              e.currentTarget.hidden = false;
            }}
          />
        )}
        <div className="safe-area" style={{ inset: `${state.inset ?? 0}%` }}>
          <div className="layout">
            <header>
              <span className="die" aria-hidden="true" />
              さーばるボドゲ部
              {(scene.kind === "showcase" || scene.kind === "countdown" || match) && (
                <div className="stamp">
                  {scene.kind !== "countdown" && remainingMinutes !== null && (
                    <small>残り {remainingText(remainingMinutes)}</small>
                  )}
                  <time dateTime={clock}>
                    {clock.slice(0, 2)}
                    <Colon />
                    {clock.slice(3)}
                  </time>
                </div>
              )}
            </header>
            {match && scores ? (
              <Scoreboard
                key={match.matchId}
                match={match}
                scores={scores}
                join={largeQR ? link.url : undefined}
                cover={games.find((game) => game.id === match.gameId)?.cover}
              />
            ) : scene.kind === "countdown" ? (
              <div className="center countdown">
                残り<strong>{remainingMinutes}</strong>分
              </div>
            ) : scene.kind === "showcase" ? (
              <Feature
                now={now}
                key={games[scene.index].id}
                work={games[scene.index]}
                index={scene.index}
                total={games.length}
              />
            ) : (
              <div className="center clock-scene">
                <Clock clock={clock} now={now} />
                {remainingMinutes !== null &&
                  (candidates.length ? (
                    <aside>
                      残り
                      <div>
                        <strong>{remainingText(remainingMinutes)}</strong>
                      </div>
                      <div className="choices">
                        今から遊べるゲーム候補
                        {candidates.map((game) => (
                          <div key={game.id}>
                            <span>{game.title}</span>
                            {game.playTimeMax}分
                          </div>
                        ))}
                      </div>
                    </aside>
                  ) : (
                    <div className="clock-remaining">残り {remainingText(remainingMinutes)}</div>
                  ))}
                {scene.kind === "clock" && scene.lights !== undefined && (
                  <div className="chime" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <span className="chime-dot" key={step} data-lit={step <= (scene.lights ?? 0)} />
                    ))}
                  </div>
                )}
              </div>
            )}
            <Confetti match={match} watching={!!watching} podium={!!scores?.podium} />
            <footer>
              {(!watching || (showQR && !largeQR)) && (
                <div className="qr">
                  <QRCodeSVG value={link.url} marginSize={4} title={link.label} />
                  {link.label}
                </div>
              )}
              <Track quietUntil={scores?.quietUntil ?? 0} />
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
});
