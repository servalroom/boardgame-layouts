import type { Work } from "./catalog.ts";
import type { DirectorState } from "./director.ts";

export type ScreenState = {
  director: DirectorState;
  games: Work[];
  background: "white" | "scenery" | "covers";
  digits: "flip" | "bold";
};
export function initialState(now: number): ScreenState {
  return {
    games: [],
    background: "white",
    digits: "flip",
    director: { mode: "auto", modeStartedAt: now, endsAt: null, watchingMatchId: null },
  };
}

export function broadcast(channel: BroadcastChannel, state: ScreenState) {
  const send = () => channel.postMessage(state);
  channel.onmessage = ({ data }) => {
    if (data === "ready") send();
  };
  send();
}

export function subscribe(channel: BroadcastChannel, receive: (state: ScreenState) => void) {
  channel.onmessage = ({ data }) => {
    if (data !== "ready") receive(data);
  };
  channel.postMessage("ready");
}
