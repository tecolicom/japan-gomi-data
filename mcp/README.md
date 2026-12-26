# ごみの日を答える窓口

AI エージェントなどから「この町の今日のごみは？」と聞かれて、短い文で答える小さなサーバーです。
データは持たず、GitHub Pages で配信している [`ics/`](../README.md) のファイルを読んで答えます。

**まだどこにも配置していません。** 手元では次のように試せます。

```bash
npm run build:ics     # ics/ を作る
npm run mcp           # http://localhost:8788/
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
| `check.mjs` | 全コース・全日を `.ics` と突き合わせる (`npm run check:mcp`)。`--live` で公開中のファイルを読む |

町名の引き方は [`tools/_lib/places.mjs`](../tools/_lib/places.mjs) で、索引を作る側と同じものを使います。
実行に要る部品はありません。

## 配置する前に

`wrangler.jsonc` は、配置しても外から開けない状態にしてあります。自動で配置する仕組みも入れていません。

- 公開する URL を決めて `routes` に書く
- `npx wrangler deploy -c mcp/wrangler.jsonc` で配置する
- 使いすぎに備えて、利用額の上限を決める
- 開かれた URL には町名が入るので、`invocation_logs` は `false` のままにする

## 分かっている限界

- MCP は、`initialize` から始まる手順 (2025-11-25 版まで) に対応しています。2026-07-28 版の手順だけを話す相手とはつながりません。両方を話す相手とはつながります。
- 町名の約 3 割は、1 つの地区に決まりません (`npm run check:places`)。
