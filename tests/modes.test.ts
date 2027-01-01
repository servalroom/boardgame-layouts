import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcut } from "../src/modes.ts";

test("数字キーだけで表示を選び、変換中や修飾キー付きの入力は無視する", () => {
  const event = {
    key: "1",
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    isComposing: false,
    repeat: false,
    defaultPrevented: false,
  };
  assert.deepEqual(
    ["1", "2", "3", "4", "5"].map((key) => shortcut({ ...event, key })),
    ["auto", "showcase", "clock", "suggestions", undefined],
  );
  for (const flag of ["ctrlKey", "altKey", "shiftKey", "metaKey", "isComposing", "repeat", "defaultPrevented"])
    assert.equal(shortcut({ ...event, [flag]: true }), undefined);
});
