import { type DirectorState, endOfSession } from "./director.ts";

// 両画面に基準時刻を一度だけ送り、タイマーのずれや再接続で進行が変わらないようにする。
export type Rehearsal = {
  director: DirectorState;
  realAt: number;
  virtualAt: number;
  rate: number;
};

export function startRehearsal(realAt: number, time: string, end: string): Rehearsal {
  const start = endOfSession(realAt, time.slice(0, 5));
  if (start === null) throw new RangeError("開始時刻が必要です");
  const virtualAt = start + Number(time.slice(6) || 0) * 1000;
  return {
    director: { mode: "auto", modeStartedAt: virtualAt, endsAt: endOfSession(realAt, end), watchingMatchId: null },
    realAt,
    virtualAt,
    rate: 0,
  };
}

export function rehearsalNow(run: Rehearsal, realNow: number) {
  return run.virtualAt + Math.max(0, realNow - run.realAt) * run.rate;
}

export function changeRate(run: Rehearsal, realAt: number, rate: number): Rehearsal {
  return { ...run, virtualAt: rehearsalNow(run, realAt), realAt, rate };
}
