# Boardgame Layouts 開発ガイド

応答、レビュー、PR の説明は日本語で書く。コミット件名は Conventional Commits の形式を使い、説明を日本語にする。

## 設計上の前提

- 表示の変更では [会場表示の仕様](docs/display.md)、画面間の同期や Shelf 連携の変更では [画面構成と Shelf 連携](docs/architecture.md) を確認する。
- 自動ディレクターの判定は `src/director.ts` に集約する。時刻は引数で渡し、表示用に丸めた残り分数を切り替えや候補選定に使わない。
- 操作画面が表示状態と音声を管理する。テレビの再接続や表示の切り替えで BGM を中断しない。
- 観戦中は Shelf が公開を許可した情報だけを扱う。非公開の得点が並び順から推測できないことも確認する。

## 検証

- `mise install --locked` と `npm ci` で依存関係を揃え、`mise run ci` でテスト、整形チェック、lint、型チェック、ビルド を実行する。整形を適用するには `mise run format` を使う。
- 挙動を変更するときは対応するテストを追加・更新する。時刻に依存する処理では境界の直前と到達時を固定時刻で検証する。
- GitHub Actions の `uses` を変更したら、`mise run lock` でロックファイルを生成し、`gh actions-lock --verify` で検証する。

## コミットと PR

- `oyakodon/skills` の `smart-commit`、`push-and-pr`、`fix-pr-comments` を該当する作業で使う。コミットの署名を確認する。
- UI を変更したら、操作画面とテレビ画面のうち変更が見える画面を架空のデータで確認する。比較画像は PR Artifacts に添付し、コミットには含めない。
- 実音源、個人情報、認証情報、作業中のメモはコミットや PR 添付物に含めない。
