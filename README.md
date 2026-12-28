# 飲み会盛り上げアプリ

全員が自分のスマホで参加する、飲み会用のゲーム集（Webアプリ）。Cloudflare Workers + Durable Objects + React。

## 動かし方

```sh
npm install
npm run dev      # http://localhost:5173 （同じWi-Fiのスマホからは表示される Network のURLで）
npm test         # 部屋とゲームのロジックのテスト
npm run deploy:all  # ビルドして、部屋の通信（Worker）と画面（Pages: nomikai-moriage.pages.dev）を両方公開
                    # ※ npx wrangler deploy 単体は古いビルドを上げることがあるので使わない
```

## パソコンなしで公開する

GitHub の [Actions →「公開」](https://github.com/mathmuscle/nomikai-app/actions/workflows/deploy.yml) の「Run workflow」で、main の内容を公開する。
main に取り込んだだけでは公開されない。Cloudflare の鍵は、リポジトリの Secrets の `CLOUDFLARE_API_TOKEN` に入れる（鍵の値はコードやチャットに書かない）。

## 構成

- `worker/index.ts` … API と、部屋ごとの Durable Object（WebSocketで全員をつなぐ）
- `shared/` … 部屋とゲームのロジック（ブラウザとWorkerで共通・テストあり）
- 出たお題の記録 … `shared/seen.ts`。お題のあるゲームを足すときは、ここにも足す（部屋の中で、全部出るまで同じものを出さない。罰ゲームは毎回ランダム）
- 流れ … 待合室 → 参加確認 → ゲーム選び → ルール確認・全員の準備OK → ゲーム → 結果
- `src/` … 画面（React）
- ひとりで試す（`/try`）… サーバーを使わず、ページの中だけで部屋を動かす（`shared/solo.ts`）。ほかの参加者の動きは `shared/bots.ts`。ゲームを足すときは、ここにも動きを足す
