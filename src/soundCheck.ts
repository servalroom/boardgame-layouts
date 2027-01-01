// BGM の音源や再生位置は触らず、操作画面の既定の出力先を確認する。
export async function playTestTone(bgm: HTMLAudioElement) {
  if (!bgm.paused) return;
  const context = new AudioContext();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      // メディアキーなどで BGM が始まった場合もテスト音を止める。
      stop = resolve;
      bgm.addEventListener("play", stop, { once: true });
      timeout = setTimeout(() => reject(new Error("音声出力が応答しません")), 3000);
      const tone = context.createOscillator();
      const level = context.createGain();
      tone.connect(level);
      level.connect(context.destination);
      tone.frequency.value = 660;
      const start = context.currentTime;
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(0.08, start + 0.03);
      level.gain.linearRampToValueAtTime(0, start + 0.6);
      tone.onended = () => resolve();
      tone.start(start);
      tone.stop(start + 0.6);
      void context.resume().catch(reject);
    });
  } finally {
    clearTimeout(timeout);
    if (stop) bgm.removeEventListener("play", stop);
    await context.close();
  }
}
