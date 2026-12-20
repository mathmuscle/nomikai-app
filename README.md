# 飲み会盛り上げアプリ

全員が自分のスマホで参加する、飲み会用のゲーム集（Webアプリ）。Cloudflare Workers + Durable Objects + React。

## 動かし方

```sh
npm install
npm run dev      # http://localhost:5173 （同じWi-Fiのスマホからは表示される Network のURLで）
npm test         # 部屋とゲームのロジックのテスト
npm run deploy   # Cloudflareに公開（初回は npx wrangler login が必要）
```

## 構成

- `worker/index.ts` … API と、部屋ごとの Durable Object（WebSocketで全員をつなぐ）
- `shared/` … 部屋とゲームのロジック（ブラウザとWorkerで共通・テストあり）
- `src/` … 画面（React）
