export type Report = { id: string; full: boolean; awake: boolean; visible: boolean };
const interval = 3000;
export function currentDisplays(entries: Map<string, Report & { at: number }>, now: number) {
  for (const [id, report] of entries) if (now - report.at >= interval * 4) entries.delete(id);
  return Array.from(entries.values());
}

export function monitor(id: string, update: (reports: Report[]) => void) {
  const channel = new BroadcastChannel(`${id}:display`);
  const entries = new Map<string, Report & { at: number }>();
  const refresh = () => update(currentDisplays(entries, Date.now()));
  channel.onmessage = ({ data }) => {
    if (!data || typeof data.id !== "string") return;
    if (data.closed) entries.delete(data.id);
    else entries.set(data.id, { ...data, at: Date.now() });
    refresh();
  };
  const probe = () => channel.postMessage("check");
  const poll = window.setInterval(() => {
    probe();
    refresh();
  }, interval);
  probe();
  window.addEventListener("pageshow", probe);
  document.addEventListener("visibilitychange", probe);
  return () => {
    window.clearInterval(poll);
    window.removeEventListener("pageshow", probe);
    document.removeEventListener("visibilitychange", probe);
    channel.close();
  };
}

export function reportDisplay(session: string) {
  const channel = new BroadcastChannel(`${session}:display`);
  const id = crypto.randomUUID();
  let lock: WakeLockSentinel | undefined;
  let pending = false;
  let active = true;
  const visible = () => active && document.visibilityState === "visible";
  function send() {
    if (active)
      channel.postMessage({
        id,
        visible: visible(),
        full: !!document.fullscreenElement,
        awake: !!lock && !lock.released,
      } satisfies Report);
  }
  function release() {
    const previous = lock;
    lock = undefined;
    void previous?.release().catch(() => {});
  }
  async function sync() {
    if (!visible()) release();
    send();
    if (!visible() || pending || lock || !navigator.wakeLock) return;
    pending = true;
    try {
      const held = await navigator.wakeLock.request("screen");
      if (!visible() || held.released) {
        await held.release();
        return;
      }
      lock = held;
      held.addEventListener(
        "release",
        () => {
          if (lock !== held) return;
          lock = undefined;
          send();
        },
        { once: true },
      );
    } catch {
      // 非対応・省電力モード・権限拒否でも通常の表示を続ける。
    } finally {
      pending = false;
      send();
    }
  }
  const hide = () => {
    active = false;
    release();
    channel.postMessage({ id, closed: true });
  };
  const show = () => {
    active = true;
    void sync();
  };
  channel.onmessage = ({ data }) => {
    if (data === "check") send();
  };
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("visibilitychange", sync);
  const poll = window.setInterval(sync, interval);
  void sync();
  return () => {
    window.clearInterval(poll);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", show);
    document.removeEventListener("fullscreenchange", sync);
    document.removeEventListener("visibilitychange", sync);
    hide();
    channel.close();
  };
}

export function externalScreen<T extends { isInternal: boolean }>(current: T, screens: readonly T[]) {
  return (
    screens.find((screen) => screen !== current && !screen.isInternal) ?? (current.isInternal ? undefined : current)
  );
}
