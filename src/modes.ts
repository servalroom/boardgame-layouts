import type { Mode } from "./director.ts";
export const modes = [
  { mode: "auto", name: "自動", key: "1" },
  { mode: "showcase", name: "作品紹介", key: "2" },
  { mode: "clock", name: "大時計", key: "3" },
  { mode: "suggestions", name: "あと一戦", key: "4" },
] as const satisfies readonly { mode: Mode; name: string; key: string }[];

export function shortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "altKey" | "shiftKey" | "metaKey" | "ctrlKey" | "repeat" | "isComposing" | "defaultPrevented"
  >,
) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.altKey ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;
  return modes.find((item) => item.key === event.key)?.mode;
}
