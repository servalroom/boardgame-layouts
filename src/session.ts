import type { Watch } from "./watch.ts";
import type { Work } from "./catalog.ts";
import type { Rehearsal } from "./rehearsal.ts";
import type { DirectorState } from "./director.ts";

export type ScreenState = {
  director: DirectorState;
  rehearsal?: Rehearsal;
  watch: Watch | null;
  games: Work[];
  inset: number;
  background: "white" | "scenery" | "covers" | "tone";
};
export const maxInset = 10;
export const defaultBackground = "covers";

export function initialState(now: number): ScreenState {
  return {
    games: [],
    watch: null,
    background: defaultBackground,
    inset: 0,
    director: { mode: "auto", modeStartedAt: now, endsAt: null, watchingMatchId: null },
  };
}

export function broadcast<T>(channel: BroadcastChannel, state: T) {
  const send = () => channel.postMessage(state);
  channel.onmessage = ({ data }) => {
    if (data === "ready") send();
  };
  send();
}

export function subscribe<T>(channel: BroadcastChannel, receive: (state: T) => void) {
  channel.onmessage = ({ data }) => {
    if (data !== "ready") receive(data);
  };
  channel.postMessage("ready");
}
