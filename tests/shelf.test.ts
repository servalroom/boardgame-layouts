import { addedToday } from "../src/catalog.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGames, gameLink, shelf, requestShelf, ShelfError } from "../src/shelf.ts";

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
      createdAt: undefined,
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
  assert.equal(gameLink(feature, [], null, 0).url, `${shelf}/`);
  const scene = { kind: "suggestions" as const, gameIds: [id] };
  assert.equal(gameLink(scene, games, 48 * 60000, 0).url, `${shelf}/?maxMinutes=48`);
  assert.equal(gameLink(scene, games, 48 * 60000, 1).url, `${shelf}/?maxMinutes=47`);
  assert.equal(gameLink(scene, [], 48 * 60000, 1).label, "ゲーム一覧");
});

test("認証情報付きで Shelf の JSON を取得する", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, shelf + "/api/v1/layouts/games");
    assert.equal(options.credentials, "include");
    assert.equal(options.redirect, "error");
    return Response.json([game]);
  });
  assert.deepEqual(await requestShelf("/games", new AbortController().signal), [game]);
});

test("認証エラーと一時的な障害をステータスで区別できる", async (t) => {
  for (const status of [401, 403, 503]) {
    const stub = t.mock.method(globalThis, "fetch", async () => new Response(null, { status }));
    await assert.rejects(
      requestShelf("/games", new AbortController().signal),
      (error) => error instanceof ShelfError && error.status === status,
    );
    stub.mock.restore();
  }
});

test("呼び出し元の中断を通信に伝える", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    options.signal?.throwIfAborted();
    return Response.json([]);
  });
  await assert.rejects(requestShelf("/games", AbortSignal.abort()), { name: "AbortError" });
});

test("NEW は日本時間で当日登録の作品だけに付け、日時が不明でも作品を表示する", () => {
  const midnight = Date.parse("2026-09-01T00:00:00+09:00");
  const today = (createdAt: unknown) => addedToday(parseGames([{ ...game, createdAt }])[0], midnight);
  assert.equal(today(midnight / 1000), true);
  for (const at of [midnight / 1000 - 1, midnight / 1000 + 1, undefined, null, "invalid"])
    assert.equal(today(at), false);
});
