import { test } from "node:test";
import assert from "node:assert/strict";
import { displayPreferences, audioPreferences } from "../src/preferences.ts";

test("時計・背景と音量・リピートを別々に復元する", () => {
  const display = { digits: "bold", background: "tone" };
  const audio = { volume: 0, repeat: "one" };
  const storage = { getItem: (key: string) => JSON.stringify(key === "layouts.display" ? display : audio) };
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
    assert.deepEqual(displayPreferences.load({ getItem }), { digits: "flip", background: "white" });
  }
});
