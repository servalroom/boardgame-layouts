import { useEffect, useState } from "react";
import { externalScreen, monitor, type Report } from "./displaySession.ts";
import { Icon } from "./Icon.tsx";

export function DisplayLink({ id }: { id: string }) {
  const [reports, setReports] = useState<Report[]>([]);
  const [seen, setSeen] = useState(false);
  useEffect(
    () =>
      monitor(id, (next) => {
        setReports(next);
        if (next.length) setSeen(true);
      }),
    [id],
  );
  const visible = reports.filter((r) => r.visible);
  const connected = reports.length > 0;
  const status = !connected
    ? seen
      ? "テレビ切断"
      : "テレビ未接続"
    : reports.length === 1 && visible.length === 1
      ? "テレビ接続中"
      : `テレビ ${reports.length}画面接続・${visible.length ? `${visible.length}画面表示中` : "すべて非表示"}`;
  return (
    <div className="display-link">
      <span role="status" data-connected={connected}>
        {status}
        {visible.length > 0 && (
          <small>
            {" ・ "}
            {visible.every((r) => r.full) ? "全画面" : "ウィンドウ"}
            {" ・ "}
            {visible.every((r) => r.awake) ? "スリープ抑止中" : "スリープ抑止なし"}
          </small>
        )}
      </span>
      <a href={`?tv=${id}`} target="_blank" rel="noopener">
        {connected ? "別の画面を開く" : seen ? "テレビを開き直す" : "テレビ画面を開く"} <Icon name="external" />
      </a>
    </div>
  );
}

type Display = Screen & { isInternal: boolean };
type MultiWindow = Window & { getScreenDetails?: () => Promise<{ currentScreen: Display; screens: Display[] }> };
export function FullscreenTools() {
  const [message, setMessage] = useState("");
  const [extended, setExtended] = useState(false);
  useEffect(() => {
    const display = screen as Screen & Partial<EventTarget> & { isExtended?: boolean };
    const detect = () => setExtended(!!(window as MultiWindow).getScreenDetails && !!display.isExtended);
    detect();
    display.addEventListener?.("change", detect);
    return () => display.removeEventListener?.("change", detect);
  }, []);
  async function enter(external: boolean) {
    setMessage("");
    try {
      let options: FullscreenOptions & { screen?: Display } = {};
      if (external) {
        const details = await (window as MultiWindow).getScreenDetails?.();
        const target = details && externalScreen(details.currentScreen, details.screens);
        if (!target) {
          setMessage("外部画面が見つかりません");
          return;
        }
        options = { screen: target };
      }
      await document.documentElement.requestFullscreen(options);
    } catch {
      setMessage(
        external ? "外部画面に移動できません。手動で移動してください" : "ブラウザの全画面機能をお使いください",
      );
    }
  }
  return (
    <div className="fullscreen-tools">
      {message && <div role="status">{message}</div>}
      {extended && (
        <button type="button" onClick={() => void enter(true)}>
          外部画面で全画面
        </button>
      )}
      {document.fullscreenEnabled && (
        <button type="button" onClick={() => void enter(false)}>
          全画面にする
        </button>
      )}
    </div>
  );
}
