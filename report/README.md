# 知らせ方のページの受け口

[知らせ方のページ](../report.html) から登録なしで届いた文を、公開の Discord チャンネルに載せる小さなサーバーです。
Discord の webhook の URL は、知っていればだれでも投稿できる鍵なので、公開のページには置けません。そのため、間にこの受け口を置きます。

```
report.html (GitHub Pages) → 受け口 (Cloudflare Workers) → Discord の webhook
```

**このリポジトリの main に入れても、受け口は配置されません。** 下の手順で置いたときに動きます。

## 受け口がすること

| 心配なこと | していること |
|---|---|
| 機械からの大量の投稿 | Cloudflare Turnstile で、人が送っていることを確かめる |
| 連投 | 同じ所からは 1 分に 3 件、全体で 1 分に 20 件まで。Cloudflare の拠点ごとに数える、おおよその制限 |
| `@everyone` などの通知 | `allowed_mentions` で、だれにも通知しない |
| 悪いサイトへのリンク | 届いた文を枠 (コードブロック) に入れ、リンクにしない。見本の画像も出さない |
| 個人の情報 | 電話番号とメールアドレスらしいものがあれば、載せる前に止める。名前と番地は機械では見分けられないので、ページで書かないようにお願いする |
| 送った人の情報 | 名前も連絡先も聞かない。IP アドレスは連投を数えるためだけに使い、記録にも Discord にも残さない |
| ほかのサイトからの送信 | 知らせ方のページからの送信だけを受ける |

止まらない嫌がらせがあれば、Discord で webhook を消してください。その時から載らなくなり、ページには「いまは受け付けていません」と出ます。

Discord の AutoMod (自動の見張り) は、サーバーに入れたアプリの投稿を見ません。webhook の投稿も見ないと考えて、載ったものは人が見て、よくないものを消します。

## 手元で試す

```bash
node report/local.mjs
```

http://127.0.0.1:8790/report.html から送ると、http://127.0.0.1:8790/discord に、載る形の見本が出ます。Discord にも Cloudflare にも送りません。

## 置く

1. **Discord:** 公開のサーバーにフォーラムのチャンネルを作り、設定の「連携サービス」→「ウェブフック」で webhook を作る。ふつうのテキストチャンネルにするときは、`wrangler.jsonc` の `FORUM` を `false` にする
2. **Cloudflare:** Turnstile でウィジェットを作る。ホスト名は `tecolicom.github.io`、モードは Managed。サイトキーとシークレットキーが出る
3. **受け口:** 置いてから、鍵を 2 つ入れる。貼り付けた値は画面に出ない

   ```bash
   npx wrangler@4 deploy -c report/wrangler.jsonc
   npx wrangler@4 secret put DISCORD_WEBHOOK_URL -c report/wrangler.jsonc
   npx wrangler@4 secret put TURNSTILE_SECRET -c report/wrangler.jsonc
   ```

4. **ページ:** `report.html` の `#REPORT_URL` を受け口の住所 (`https://gomi-report.tecoli.com/`) に、`#SITE_KEY` をサイトキーに変えて公開する
5. **確かめる:** 公開したページから 1 件送り、Discord に載ることを見て、消す

鍵 (webhook の URL とシークレットキー) は、リポジトリ、Issue、チャットに書かないでください。サイトキーは公開してよいものです。

## 参考にした資料

- [登録を必須にした 136 の wiki を調べた論文](https://arxiv.org/pdf/2111.10688): 減った編集の 86% は、取り消されていない編集だった
- [Discord の webhook](https://docs.discord.com/developers/resources/webhook)、[AutoMod](https://support.discord.com/hc/articles/4421269296535)
- [Turnstile の検証](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)、[Workers の連投の制限](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
