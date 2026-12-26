# 護美てこり (ごみてこり) — 日本のごみ収集日を答える窓口

AI エージェントなどから「この町の今日のごみは？」と聞かれて、短い文で答える小さなサーバーです。
データは持たず、GitHub Pages で配信している [`ics/`](../README.md) のファイルを読んで答えます。

公開する住所は `gomi.tecoli.com` の予定で、**まだ配置していません。** 手元では次のように試せます。

```bash
npm run build:ics     # ics/ を作る
npm run mcp           # http://localhost:8788/api
curl -G http://localhost:8788/api/v1/find --data-urlencode city=高岡市 --data-urlencode area=石瀬
curl "http://localhost:8788/api/v1/day?id=takaoka/1&format=text"
```

## 使い方

同じ答えを、MCP (`POST /mcp`) と普通の URL の両方で返します。ログインは要りません。

| MCP の道具 | URL | すること |
|---|---|---|
| `find_place` | `GET /api/v1/find?city=&area=` | 町名から地区を探し、`id` を返す |
| `get_schedule` | `GET /api/v1/day?id=&date=&days=` | その日に収集するごみを答える |

地区は最初に 1 回だけ探し、`id` を覚えておきます。`say` は、そのまま読み上げられる文です。
URL のほうは `format=text` を付けると `say` だけを返します。
使い方は `/api` にあり、`/` などを人が開いたときは、カレンダーのページへ転送します。

## 答え方の決まり

間違った日を言い切らないための決まりです。変えるときは `mcp.test.mjs` も合わせます。

- 今日と明日は、日本時間でサーバーが決める。
- 町名の候補が複数なら全部返し、利用者に選んでもらう。似た名前しか無いときも決めない。
- 町の一部だけの日程に当たったら、`confirm` を返して場所を確かめてもらう。
- 収集があるか確認できていない日 (`unknown`) と、日程の期間の外 (`out_of_range`) は、「収集なし」と言わない。

## ファイル

| ファイル | 役割 |
|---|---|
| `gomi.mjs` | 地区を探し、その日のごみを文にする。Cloudflare にも Node にも依らない |
| `app.mjs` | MCP と URL の入り口 |
| `worker.mjs` | Cloudflare Workers とのつなぎ目。読んだファイルを 1 時間置く |
| `local.mjs` | 手元で動かす |
| `wrangler.jsonc` | Cloudflare の設定。住所・名前・データの場所もここ |
| `smoke.mjs` | 動いている窓口に外から聞いて確かめる |
| `check.mjs` | 全コース・全日を `.ics` と突き合わせる (`npm run check:mcp`)。`--live` で公開中のファイルを読む |

町名の引き方は [`tools/_lib/places.mjs`](../tools/_lib/places.mjs) で、索引を作る側と同じものを使います。
実行に要る部品はありません。

## 自分の窓口を作る

フォークしたら、`wrangler.jsonc` の上半分だけを変えます。コードは変えなくて済みます。

| 設定 | 入れるもの |
|---|---|
| `name` | Cloudflare の中での名前 |
| `routes` | 公開する住所。自分の Cloudflare にあるドメインが要る。無ければこの行を消し、`workers_dev` を `true` にする |
| `TITLE`、`YOMI` | 窓口の名前と読み |
| `SITE_URL` | 自分の GitHub Pages の住所 (`/` で終わる)。日程はここの `ics/` から読む |
| `CREDIT` | 答えに付けるデータの出典 |
| `limits` | 有料プランだけの設定。無料プランではこの行を消す |

## 配置する

自動で配置する仕組みは入れていません。手元から配置します。

```bash
npx wrangler@4 login                                     # 初回だけ
npx wrangler@4 deploy -c mcp/wrangler.jsonc --dry-run    # 送らずに確かめる
npx wrangler@4 deploy -c mcp/wrangler.jsonc              # 配置する
node mcp/smoke.mjs https://gomi.tecoli.com               # 外から聞いて確かめる
```

- 住所と証明書は Cloudflare が作ります。その住所に CNAME の記録がすでにあると、配置できません。
- 1 つ前に戻すときは `npx wrangler@4 rollback -c mcp/wrangler.jsonc`、やめるときは `npx wrangler@4 delete -c mcp/wrangler.jsonc`。
- 使いすぎに備える[利用額の上限](https://developers.cloudflare.com/workers/platform/spend-management/)は、アカウントの Workers 全部に共通です。達すると、ほかの Worker も止まります。
- 開かれた URL には町名が入るので、`invocation_logs` は `false` のままにします。

## エージェントにつなぐ

MCP のつなぎ先は `https://gomi.tecoli.com/mcp` で、認証は「なし」です。

- **Claude**: 設定の「コネクタ」で、カスタムコネクタとしてこの住所を足す
- **Claude Code**: `claude mcp add --transport http gomi https://gomi.tecoli.com/mcp`
- MCP を使えない相手には、`https://gomi.tecoli.com/api` を読んでもらう

## MCP の版

前の手順 (`initialize` から始まる 2025-11-25 版まで) と、今の手順 (挨拶のない 2026-07-28 版) の両方に答えます。
誰でも使える、読むだけの窓口なので、`Origin` はどこからでも受け付けます。

## 分かっている限界

- 町名の約 3 割は、1 つの地区に決まりません (`npm run check:places`)。
