# 高崎市 収録の資料

高崎市のごみカレンダーを作ったときに見た一次資料です。
次の版 (令和9年度、2027年3月ごろ公開の見込み) を作るときの見比べや、記事の執筆に使えるように残しています。

## ライセンスの注意

**市の資料 (このディレクトリのファイルすべて) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は高崎市にあります。収集日の照合・記録のための引用として、出典を明記して置いています。
転載するときは市の利用条件を確かめてください。

## 市の資料

取得日はすべて 2026-12-15 (UTC)。画像は PDF を pypdfium2 で 1.3 倍に描いたもの。
PDF はどれも「ごみかわら版・年間収集カレンダー」の一覧 https://www.city.takasaki.gunma.jp/page/2171.html のリンク先。

| ファイル | 中身 | 出典 |
|---|---|---|
| `37135-p1.jpg`・`37135-p2.jpg` | 年間収集カレンダー 令和8年度 高崎地域 (町内会名と燃やせないごみ・資源物収集日の表。テキストで読める) | https://www.city.takasaki.gunma.jp/uploaded/attachment/37135.pdf |
| `37137-p1.jpg` | 同 倉渕地域 (日めくり型。塗りの色で収集の種類) | https://www.city.takasaki.gunma.jp/uploaded/attachment/37137.pdf |
| `37139-p1.jpg`・`37139-p2.jpg` | 同 箕郷地域 (2 ページ目は区ごとの資源物・危険物ステーションの一覧) | https://www.city.takasaki.gunma.jp/uploaded/attachment/37139.pdf |
| `37141-p1.jpg` | 同 群馬地域 | https://www.city.takasaki.gunma.jp/uploaded/attachment/37141.pdf |
| `37144-p1.jpg` | 同 榛名地域 | https://www.city.takasaki.gunma.jp/uploaded/attachment/37144.pdf |
| `37146-p1.jpg` | 同 吉井地域 (左: 燃やせないごみ・資源物、右: 資源物 (紙類・ペットボトル)) | https://www.city.takasaki.gunma.jp/uploaded/attachment/37146.pdf |
| `44735-p1.jpg` | ごみかわら版 2026 高崎地域 1 ページ目 (家庭ごみと資源物の分け方・出し方) | https://www.city.takasaki.gunma.jp/uploaded/attachment/44735.pdf |

箕郷・群馬・榛名・吉井の見出しと町内会名は、これらの画像から目視で写した (`tools/html-extractor/takasaki/verify.mjs` の `MANUAL`)。

町内会別ごみ収集表 (https://www.city.takasaki.gunma.jp/page/5492.html)、新町地域 (1518.html)、年末年始 (5815.html)、
祝日 (4287.html)、ほかの地域のごみかわら版 (44736〜44741.pdf) は残していない。
`tools/html-extractor/takasaki/` の `node fetch.mjs` で取り直せる (2026-12-15 時点の内容は meta.yaml に要約)。
