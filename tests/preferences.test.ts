import { initialState } from "../src/session.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { displayPreferences, audioPreferences } from "../src/preferences.ts";

test("背景・余白と音量・リピートを別々に保存して復元する", () => {
  const display = { inset: 5, background: "tone" } as const;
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
test("旧設定の時計の書体を取り除き、背景は維持する", () => {
  for (const digits of ["bold", "flip"]) {
    const getItem = () => JSON.stringify({ digits, background: "white" });
    assert.deepEqual(displayPreferences.load({ getItem }), { inset: 0, background: "white" });
  }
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
    assert.deepEqual(displayPreferences.load({ getItem }), { inset: 0, background: "covers" });
  }
});
test("保存領域に書き込めなくても設定変更を妨げない", () => {
  const storage = {
    setItem() {
      throw new DOMException("容量不足", "QuotaExceededError");
    },
  };
  assert.doesNotThrow(() => displayPreferences.save({ inset: 0, background: "covers" }, storage));
  assert.doesNotThrow(() => audioPreferences.save({ volume: 25, repeat: "one" }, storage));
});

test("初期背景は箱絵の横スクロールで、保存した白地は維持する", () => {
  assert.equal(initialState(0).background, "covers");
  assert.equal(displayPreferences.load({ getItem: () => '{"background":"unknown"}' }).background, "covers");
  assert.equal(displayPreferences.load({ getItem: () => '{"background":"white"}' }).background, "white");
});

test("画面の余白は初期値なしで、範囲外の設定は背景を保ったまま戻す", () => {
  assert.equal(initialState(0).inset, 0);
  for (const inset of [0, 1, 10, 11, -1, 1.5, "5", null]) {
    const getItem = () => JSON.stringify({ inset, background: "tone" });
    assert.deepEqual(displayPreferences.load({ getItem }), {
      inset: inset === 1 || inset === 10 ? inset : 0,
      background: "tone",
    });
  }
});
