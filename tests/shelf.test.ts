import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGames, gameLink, shelf } from "../src/shelf.ts";
import { samples } from "../src/samples.ts";

const id = crypto.randomUUID();
const game = {
  id,
  title: "潮風",
  minPlayers: 2,
  maxPlayers: 4,
  playTimeMin: null,
  playTimeMax: 45,
  thumbnailUrl: "/img/games/a/b.jpg",
  ownerId: "private",
  playedByMe: true,
};
test("会場に必要な項目だけで全件を組み立てる", () => {
  assert.deepEqual(parseGames([game]), [
    {
      id,
      title: "潮風",
      players: "2〜4人",
      playTimeMin: undefined,
      playTimeMax: 45,
      cover: `${shelf}/img/games/a/b.jpg`,
      detail: `${shelf}/games/${id}`,
    },
  ]);
  assert.throws(() => parseGames([game, { ...game, id: "../" }]));
  const [other] = parseGames([{ ...game, maxPlayers: null, thumbnailUrl: "https://example.com/a.jpg" }]);
  assert.equal(other.cover, undefined);
  assert.equal(other.players, "2人〜");
});
test("詳細は作品に対応し、候補リンクの分数は切り捨てる", () => {
  const games = parseGames([game]);
  const feature = { kind: "showcase", index: 0 } as const;
  assert.equal(gameLink(feature, games, null, 0).url, `${shelf}/games/${id}`);
  assert.equal(gameLink(feature, samples, null, 0).url, `${shelf}/`);
  const scene = { kind: "suggestions" as const, gameIds: [id] };
  assert.equal(gameLink(scene, games, 48 * 60000, 0).url, `${shelf}/?maxMinutes=48`);
  assert.equal(gameLink(scene, games, 48 * 60000, 1).url, `${shelf}/?maxMinutes=47`);
  assert.equal(gameLink(scene, samples, 48 * 60000, 1).label, "ゲーム一覧");
});
