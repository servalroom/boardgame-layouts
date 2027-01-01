import { z } from "zod";
import type { Work } from "./catalog.ts";
import type { displayAt } from "./director.ts";

export const shelf = "https://game.servalroom.com";
export const api = `${shelf}/api/v1/layouts`;

export class ShelfError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Shelf HTTP ${status}`);
    this.status = status;
  }
}

export async function requestShelf(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${api}${path}`, {
    credentials: "include",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  if (!response.ok) throw new ShelfError(response.status);
  return response.json();
}

const count = z.int().positive();
const game = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1),
  minPlayers: count,
  maxPlayers: count.nullable(),
  playTimeMin: count.nullable(),
  playTimeMax: count.nullable(),
  thumbnailUrl: z.string().nullable(),
  createdAt: z.int().nonnegative().optional().catch(undefined),
});

export function parseGames(data: unknown): Work[] {
  return z
    .array(game)
    .parse(data)
    .map(({ id, title, minPlayers: min, maxPlayers: max, playTimeMin, playTimeMax, thumbnailUrl, createdAt }) => {
      const players = max === null ? `${min}人〜` : min === max ? `${min}人` : `${min}〜${max}人`;
      const cover =
        thumbnailUrl && /^\/img\/[a-zA-Z0-9_/-]+\.jpg$/.test(thumbnailUrl) ? `${shelf}${thumbnailUrl}` : undefined;
      return {
        id,
        title,
        players,
        playTimeMin: playTimeMin ?? undefined,
        playTimeMax,
        cover,
        createdAt,
        detail: `${shelf}/games/${id}`,
      };
    });
}

export function gameLink(
  scene: ReturnType<typeof displayAt>["scene"],
  games: readonly Work[],
  endsAt: number | null,
  now: number,
) {
  if (scene.kind === "showcase") {
    const url = games[scene.index]?.detail;
    if (url) return { label: "ゲーム詳細", url };
  }
  if (
    scene.kind === "suggestions" &&
    endsAt !== null &&
    scene.gameIds.every((id) => games.some((g) => g.id === id && g.detail))
  ) {
    const minutes = Math.floor((endsAt - now) / 60000);
    if (minutes > 0) return { label: "候補を見る", url: `${shelf}/?maxMinutes=${minutes}` };
  }
  return { label: "ゲーム一覧", url: `${shelf}/` };
}
