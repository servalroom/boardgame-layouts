const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LEAD = 5_000;
const CHIME = 10_000;
const SLOT = 20_000;
const JST_OFFSET = 9 * 60 * MINUTE;

export type Mode = "auto" | "showcase" | "clock" | "suggestions";

export type Game = {
  id: string;
  playTimeMax: number | null;
};

export type DirectorState = {
  mode: Mode;
  modeStartedAt: number;
  endsAt: number | null;
  // 観戦中も元のモードと開始時刻を保持する。
  watchingMatchId: string | null;
};

type Scene =
  | { kind: "clock"; lights?: number }
  | { kind: "countdown" }
  | { kind: "showcase"; index: number }
  | { kind: "suggestions"; gameIds: string[] }
  | { kind: "watch"; matchId: string };

export function japanTime(now: number) {
  return new Date(now + JST_OFFSET).toISOString();
}

// 終了時刻を設定した日に一度だけ呼び、日付を含むミリ秒値を保持する。
export function endOfSession(now: number, time: string): number | null {
  if (time === "") return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new RangeError("終了時刻は HH:mm で指定してください");
  }
  return Date.parse(`${japanTime(now).slice(0, 10)}T${time}:00+09:00`);
}

function fits(game: Game, remaining: number): game is Game & { playTimeMax: number } {
  const max = game.playTimeMax;
  return max !== null && max > 0 && max * MINUTE <= remaining;
}

function candidates(games: readonly Game[], remaining: number): string[] {
  const eligible = games.filter((game) => fits(game, remaining)).sort((a, b) => b.playTimeMax - a.playTimeMax);
  const ids = [...new Set(eligible.map((game) => game.id))];
  if (ids.length <= 3) return ids;
  return [ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]];
}

// 正時前後の15秒を通常巡回の経過時間から除き、紹介中の作品を飛ばさない。
function rotationTime(time: number) {
  const shifted = time + LEAD;
  const pause = LEAD + CHIME;
  return shifted - Math.floor(shifted / HOUR) * pause - Math.min(shifted % HOUR, pause);
}

function rotation(state: DirectorState, now: number) {
  const elapsed = Math.max(
    0,
    state.mode === "auto" ? rotationTime(now) - rotationTime(state.modeStartedAt) : now - state.modeStartedAt,
  );
  return { slot: Math.floor(elapsed / SLOT), end: Math.max(now, state.modeStartedAt) + SLOT - (elapsed % SLOT) };
}

function selectScene(state: DirectorState, games: readonly Game[], now: number, remaining: number | null): Scene {
  if (state.watchingMatchId !== null) {
    return { kind: "watch", matchId: state.watchingMatchId };
  }

  // タイマーの発火回数に依存させず、スリープ復帰時も現在の枠を求める。
  const { slot } = rotation(state, now);
  let mode = state.mode;
  if (mode === "auto") {
    if (remaining !== null && remaining <= 5 * MINUTE) return { kind: "countdown" };
    const untilHour = HOUR - (now % HOUR);
    if (untilHour <= LEAD) return { kind: "clock", lights: 1 + Math.floor((LEAD - untilHour) / 1000) };
    if (now % HOUR < CHIME || (remaining !== null && remaining <= 15 * MINUTE)) return { kind: "clock" };
    if (remaining !== null && remaining <= 30 * MINUTE) {
      // 毎分、候補一覧の後に最大2作品を紹介する。作品番号とQRは元の一覧を参照する。
      const shortSlot = Math.floor((30 * MINUTE - remaining) / SLOT);
      if (shortSlot % 3 !== 0) {
        const indices = games.flatMap((game, index) => (fits(game, remaining) ? [index] : []));
        if (!indices.length) return { kind: "clock" };
        const position = shortSlot - Math.floor(shortSlot / 3) - 1;
        return { kind: "showcase", index: indices[position % indices.length] };
      }
    }
    if (remaining !== null && remaining <= 60 * MINUTE) mode = "suggestions";
    else mode = slot % 3 === 2 ? "clock" : "showcase";
  }

  if (mode === "suggestions" && remaining !== null) {
    const gameIds = candidates(games, remaining);
    if (gameIds.length) return { kind: "suggestions", gameIds };
  }
  if (mode === "showcase" && games.length) {
    const skipped = state.mode === "auto" ? Math.floor(slot / 3) : 0;
    return { kind: "showcase", index: (slot - skipped) % games.length };
  }
  return { kind: "clock" };
}

// 作品の開始時刻は秒境界に限らない。時計の更新とは別に退場と切り替えの時刻を拾う。
const EXIT_MS = 240;
function slotEnd(state: DirectorState, now: number) {
  const { end } = rotation(state, now);
  if (state.mode !== "auto") return end;
  const chimeStart = now + HOUR - ((now + LEAD) % HOUR);
  if (state.endsAt === null) return Math.min(end, chimeStart);
  const remaining = state.endsAt - now;
  if (remaining > HOUR) return Math.min(end, chimeStart, state.endsAt - HOUR);
  if (remaining > 30 * MINUTE) return Math.min(chimeStart, state.endsAt - 30 * MINUTE);
  if (remaining > 15 * MINUTE) return Math.min(chimeStart, now + (remaining % SLOT || SLOT));
  return end;
}

export function nextTickDelay(state: DirectorState, now: number) {
  const second = 1000 - (now % 1000);
  if (state.mode !== "auto" && state.mode !== "showcase") return second;
  const left = slotEnd(state, now) - now;
  return Math.min(second, left > EXIT_MS ? left - EXIT_MS : left);
}

export function displayAt(state: DirectorState, games: readonly Game[], now: number) {
  const remaining = state.endsAt === null ? null : Math.max(0, state.endsAt - now);
  const scene = selectScene(state, games, now, remaining);
  let leaving = false;
  if (scene.kind === "showcase") {
    const end = slotEnd(state, now);
    if (end - now <= EXIT_MS) {
      const next = selectScene(state, games, end, state.endsAt === null ? null : state.endsAt - end);
      leaving = next.kind !== "showcase" || scene.index !== next.index;
    }
  }
  return {
    colonOn: Math.floor(now / 1000) % 2 === 0,
    leaving,
    clock: japanTime(now).slice(11, 16),
    remainingMinutes: remaining === null ? null : Math.ceil(remaining / MINUTE),
    scene,
  };
}

export function remainingText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes}分`;
  return rest ? `${hours}時間${rest}分` : `${hours}時間`;
}

// 復帰時や時刻補正で飛んだ分を連続再生しない。
export function minuteTick(previous: number, now: number) {
  return now > previous && now - previous <= 2000 && Math.floor(now / MINUTE) === Math.floor(previous / MINUTE) + 1;
}
