import { endOfSession } from "./director.ts";
import { initialState } from "./session.ts";

const key = "endsAt";

export function restoreControls(storage: Pick<Storage, "getItem">, now: number) {
  const state = initialState(now);
  const value = storage.getItem(key);
  if (value && /^\d+$/.test(value)) {
    const endsAt = Number(value);
    const midnight = endOfSession(now, "00:00");
    if (midnight !== null && endsAt >= midnight && endsAt < midnight + 86_400_000) {
      state.director.endsAt = endsAt;
    }
  }
  return state;
}

export function saveEndTime(storage: Pick<Storage, "setItem" | "removeItem">, endsAt: number | null) {
  if (endsAt === null) storage.removeItem(key);
  else storage.setItem(key, String(endsAt));
}
