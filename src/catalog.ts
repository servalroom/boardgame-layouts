import { japanTime } from "./director.ts";
import type { Game } from "./director.ts";

export type Work = Game & {
  title: string;
  createdAt?: number;
  players?: string;
  playTimeMin?: number;
  cover?: string;
  detail?: string;
};

export function duration(game: Work) {
  const { playTimeMax: max, playTimeMin: min } = game;
  if (!max) return min ? `${min}分〜` : null;
  return min && min < max ? `${min}〜${max}分` : `${max}分`;
}

// 画面の日本時間を使い、14時から18時にかけて暖色を増やし、22時に元の白に戻す。
export function coverWarmth(clock: string) {
  const [hour, minute] = clock.split(":").map(Number);
  const distance = Math.abs(hour * 60 + minute - 18 * 60);
  return Math.max(0, 1 - distance / (4 * 60));
}

export function landscape(clock: string) {
  const h = Number(clock.slice(0, 2));
  if (h < 5 || h >= 19) return "night";
  if (h >= 16) return "sunset";
  return "day";
}

// 長い作品名では副題や拡張名の直前を優先して改行する。
export function displayTitle(title: string) {
  if (Array.from(title).length <= 22) return title;
  return title.replace(/[ 　]+(?=[〜～]|拡張)/gu, "\n");
}

// 1周を画面幅より長くして、末尾と先頭を隙間なくつなぐ。
export function coverStrip(games: Work[], failed: ReadonlySet<string>) {
  const covers = Array.from(
    new Set(games.flatMap((game) => (game.cover && !failed.has(game.cover) ? [game.cover] : []))),
  ).slice(0, 8);
  if (covers.length < 2) return covers;
  return covers.length === 2 ? [...covers, ...covers] : covers;
}

export function addedToday(work: Work, now: number) {
  if (work.createdAt === undefined) return false;
  const added = work.createdAt * 1000;
  return added <= now && japanTime(added).slice(0, 10) === japanTime(now).slice(0, 10);
}
