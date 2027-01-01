import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { playTestTone } from "../src/soundCheck.ts";

function setup(t: TestContext) {
  const audio = Object.assign(new EventTarget(), { paused: true, currentTime: 23, volume: 0.3, loop: true });
  const oscillator = { frequency: { value: 0 }, connect() {}, start: t.mock.fn(), stop: t.mock.fn(), onended() {} };
  const gain = { setValueAtTime: t.mock.fn(), linearRampToValueAtTime: t.mock.fn() };
  const close = t.mock.fn();
  const resume = t.mock.fn(async () => {});
  class Context {
    currentTime = 0;
    close = close;
    resume = resume;
    createGain() {
      return { gain, connect() {} };
    }
    createOscillator() {
      return oscillator;
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: Context });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "AudioContext", previous);
    else Reflect.deleteProperty(globalThis, "AudioContext");
  });
  return { bgm: audio as HTMLAudioElement, oscillator, gain, close, resume };
}

test("短い確認音を小音量で鳴らし、再生位置や音量、リピートを変えない", async (t) => {
  const { bgm, oscillator, gain, close } = setup(t);
  const finished = playTestTone(bgm);
  assert.deepEqual(oscillator.stop.mock.calls[0].arguments, [0.6]);
  assert.deepEqual(
    gain.linearRampToValueAtTime.mock.calls.map((c) => c.arguments),
    [
      [0.08, 0.03],
      [0, 0.6],
    ],
  );
  oscillator.onended();
  await finished;
  assert.equal(close.mock.callCount(), 1);
  assert.deepEqual([bgm.paused, bgm.currentTime, bgm.volume, bgm.loop], [true, 23, 0.3, true]);
});

test("BGM 再生中は鳴らさず、テスト中に再生が始まれば終了する", async (t) => {
  const { bgm, oscillator, close } = setup(t);
  await playTestTone(Object.assign(new EventTarget(), { paused: false }) as HTMLAudioElement);
  assert.equal(oscillator.start.mock.callCount(), 0);
  const finished = playTestTone(bgm);
  bgm.dispatchEvent(new Event("play"));
  await finished;
  assert.equal(close.mock.callCount(), 1);
});

test("音声出力が拒否されてもリソースを解放し、失敗を通知する", async (t) => {
  const { bgm, close, resume } = setup(t);
  resume.mock.mockImplementation(async () => {
    throw new Error("拒否");
  });
  await assert.rejects(playTestTone(bgm), /拒否/);
  assert.equal(close.mock.callCount(), 1);
});
