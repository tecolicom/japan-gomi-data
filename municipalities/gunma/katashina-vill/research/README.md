# 片品村 収録の資料

片品村のごみカレンダーを作ったときに見た一次資料の画像と、できあがったカレンダーの画像です。
記事の執筆や、次の版 (令和9年度) を作るときの見比べに使えるように残しています。

## ライセンスの注意

**村の資料の画像 (下の表の「村の資料」) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は片品村にあります。収集日の照合・記録のための引用として、出典を明記して置いています。
転載するときは村の利用条件を確かめてください。
「できあがったカレンダー」の画像は japan-gomi-data のデータから作ったもので、CC BY 4.0 です。

## 村の資料

取得日はすべて 2026-12-12 (UTC)。

| ファイル | 中身 | 出典 |
|---|---|---|
| `r8gominittei-p1.jpg` | 日程表 1 ページ目の全体 (150dpi に描き直したもの) | 片品村「令和8年度 ゴミ・資源 収集日程表」(農林建設課 環境係、PDF 作成 2026-03-09) https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/files/r8gominittei.pdf |
| `r8gominittei-p2.jpg` | 日程表 2 ページ目「ゴミと資源の分別表」 | 同上 |
| `r8gominittei-p1-station-table.jpg` | 1 ページ目の「ゴミステーション収集日程表」の切り出し (200dpi)。転記の 2 系統目はこの画像から読んだ | 同上 |
| `koho-2026-12-p8-nenmatsu.png` | 「年末年始のごみの収集日程について」の記事と別表１の切り出し | 片品村「広報かたしな」令和8年12月号 8 ページ目 (誌面の 14 ページ) https://www.vill.katashina.gunma.jp/kouhou/files/121212WEBPDF.pdf (目次: https://www.vill.katashina.gunma.jp/kouhou/index.html) |
| `jisshi-keikaku-r8-bunbetsu.png` | 「分別収集する一般廃棄物」の表 (収集頻度) と「(1) 一般廃棄物の適正な収集運搬」の段落の切り出し。12/31 の扱いが広報と食い違う箇所を含む | 片品村「令和８年度片品村一般廃棄物処理実施計画」(令和８年４月) 4〜5 ページ https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/files/r8ippanhaikibutusyorizissikeikaku.pdf |

日程表の PDF はスキャンした画像で、元の画像は 200dpi・2340×1654 (横向きに保存され、表示時に 270 度回転)。
転記したときの SHA-256 は `tools/pdf-extractor/katashina-vill/sources.mjs` にある。

## できあがったカレンダー

`ics/katashina-vill/<コース>.json` を `docs/images/calendars/render.mjs` と同じ方法で月表示にしたもの
(公開前なので、render.mjs の fetch をローカルのファイル読み込みに替えて実行した)。
フォントは作業環境にあった WenQuanYi Zen Hei で、Mac の画像 (Hiragino) とは字形が少し違う。

| ファイル | 見どころ |
|---|---|
| `calendar-6-2026-12.png` | 6区 2026年12月。12/29 (火) は 6区の可燃の曜日ではない。12/31 (木) は広報どおり収集。12/30 (第5水曜) は収集なし。26 日 (第4土曜) が資源収集 |
| `calendar-6-2026-07.png` | 6区 2026年7月。7〜9月だけ金曜にも可燃がある |
| `calendar-1-2026-09.png` | 1区 2026年9月。9/22 (火、国民の休日) は「不明」にしたので何も出ない (配信の .ics では「収集日は自治体の告知をご確認ください」の予定になる) |

表示名の変更: 最初の表示名「その他 (金属・陶器・ガラス類)」は月表示のチップで切れたので、「その他（不燃）」に短くした (2026-12-12)。
上のカレンダー画像は短くしたあとの名前で作り直してある。正式な中身は taxonomy.yaml のコメントと meta.yaml の注記にある。
