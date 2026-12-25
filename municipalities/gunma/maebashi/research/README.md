# 前橋市 収録の資料

前橋市のごみカレンダーを作ったときに見た一次資料です。
次の版 (令和9年度上半期、2027年3月に配布予定) を作るときの見比べや、記事の執筆に使えるように残しています。

## ライセンスの注意

**市の資料 (このディレクトリのファイルすべて) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は前橋市にあります。収集日の照合・記録のための引用として、出典を明記して置いています。
転載するときは市の利用条件を確かめてください。

## 市の資料

取得日はすべて 2026-12-15 (UTC)。

| ファイル | 中身 | 出典 |
|---|---|---|
| `text/tekisutoshimohannki01.txt` 〜 `26.txt` (24 本) | テキスト版カレンダー (一次ソース)。取得したままのバイト列 (BOM・CRLF つき)。No.09 の後半には前の版 (令和7年度下半期) の本文が残っている | 前橋市「令和8年度下半期 家庭用資源・ごみ収集カレンダー（テキスト版）」https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/2/51306.html のリンク先 (例: https://www.city.maebashi.gunma.jp/material/files/group/47/tekisutoshimohannki01.txt) |
| `r8shimo01-p1.jpg` | PDF 版 No.1 の 1 ページ目 (表紙と 9月〜3月のカレンダー)。pypdfium2 で 1.3 倍に描いたもの | 前橋市「令和8年度下半期 家庭用資源・ごみ収集カレンダー」https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/2/51305.html のリンク先 https://www.city.maebashi.gunma.jp/material/files/group/47/r8shimo01.pdf |
| `r8shimo01-p2.jpg` | PDF 版 No.1 の 2 ページ目 (分別の仕方・清掃工場への自己搬入・「富士見地区はびんの日」の注記)。2 ページ目は全番号で共通 | 同上 |
| `r8shimo23-p1.jpg` | PDF 版 No.23 (富士見地区) の 1 ページ目。2/11 が㊡、3/11 が可燃。テキスト版 No.23 と食い違う 2 日 (meta.yaml) | https://www.city.maebashi.gunma.jp/material/files/group/47/r8shimo23.pdf |

町名の表 (51305.html・51306.html) と分別ルールのページ (https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/3/10371.html) は
HTML のままでは残していない。`tools/txt-extractor/maebashi/` の `node fetch.mjs` で取り直せる (2026-12-15 時点の内容は meta.yaml に要約)。
