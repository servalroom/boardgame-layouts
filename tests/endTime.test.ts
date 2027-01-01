import { test } from "node:test";
import assert from "node:assert/strict";
import { restoreControls, saveEndTime } from "../src/endTime.ts";
import { displayAt, endOfSession } from "../src/director.ts";

test("再読み込み時に終了日を保持し、翌日に繰り越さない", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  const now = Date.parse("2026-06-01T18:12:00+09:00");
  const remaining = (at: number) => displayAt(restoreControls(storage, at).director, [], at).remainingMinutes;
  assert.equal(remaining(now), null);
  saveEndTime(storage, endOfSession(now, "19:00"));
  assert.equal(remaining(now), 48);
  assert.equal(remaining(Date.parse("2026-06-01T23:59:59+09:00")), 0);
  assert.equal(remaining(Date.parse("2026-06-02T00:00:00+09:00")), null);
  assert.equal(remaining(now + 86_400_000), null);
  saveEndTime(storage, null);
  assert.equal(remaining(now), null);
});
