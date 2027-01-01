import { initialState } from "../src/session.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { displayPreferences, audioPreferences } from "../src/preferences.ts";

test("時計・背景と音量・リピートを別々に保存して復元する", () => {
  const display = { digits: "bold", background: "tone" } as const;
  const audio = { volume: 0, repeat: "one" } as const;
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  displayPreferences.save(display, storage);
  audioPreferences.save(audio, storage);
  assert.equal(values.get("layouts.display"), JSON.stringify(display));
  assert.equal(values.get("layouts.audio"), JSON.stringify(audio));
  assert.deepEqual(displayPreferences.load(storage), display);
  assert.deepEqual(audioPreferences.load(storage), audio);
});
test("不正な項目だけを初期値に戻し、保存領域が読めなくても起動できる", () => {
  assert.deepEqual(audioPreferences.load({ getItem: () => '{"volume":101,"repeat":"one"}' }), {
    volume: 100,
    repeat: "one",
  });
  for (const getItem of [
    () => null,
    () => "{",
    () => {
      throw Error();
    },
  ]) {
    assert.deepEqual(displayPreferences.load({ getItem }), { digits: "flip", background: "covers" });
  }
});
test("保存領域に書き込めなくても設定変更を妨げない", () => {
  const storage = {
    setItem() {
      throw new DOMException("容量不足", "QuotaExceededError");
    },
  };
  assert.doesNotThrow(() => displayPreferences.save({ digits: "bold", background: "covers" }, storage));
  assert.doesNotThrow(() => audioPreferences.save({ volume: 25, repeat: "one" }, storage));
});

test("初期背景は箱絵の横スクロールで、保存した白地は維持する", () => {
  assert.equal(initialState(0).background, "covers");
  assert.equal(displayPreferences.load({ getItem: () => '{"background":"unknown"}' }).background, "covers");
  assert.equal(displayPreferences.load({ getItem: () => '{"background":"white"}' }).background, "white");
});
