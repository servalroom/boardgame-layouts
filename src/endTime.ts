import { initialState } from "./session.ts";

const key = "endsAt";

export function restoreControls(storage: Pick<Storage, "getItem">, now: number) {
  const state = initialState(now);
  const value = storage.getItem(key);
  if (value && /^\d+$/.test(value)) {
    const endsAt = Number(value);
    if (Number.isFinite(new Date(endsAt).getTime())) state.director.endsAt = endsAt;
  }
  return state;
}

export function saveEndTime(storage: Pick<Storage, "setItem" | "removeItem">, endsAt: number | null) {
  if (endsAt === null) storage.removeItem(key);
  else storage.setItem(key, String(endsAt));
}
