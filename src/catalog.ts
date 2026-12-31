import type { Game } from "./director.ts";

export type Work = Game & {
  title: string;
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

export function landscape(clock: string) {
  const h = Number(clock.slice(0, 2));
  if (h < 5 || h >= 19) return "night";
  if (h >= 16) return "sunset";
  return "day";
}
