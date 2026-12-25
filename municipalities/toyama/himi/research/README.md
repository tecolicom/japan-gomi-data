# 氷見市 収録の資料

氷見市のごみカレンダーを作るときに見る一次資料の置き場です。

## ライセンスの注意

**市の資料 (PDF) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は氷見市にあります。収集日の照合・記録のための引用として、出典を明記して置いています。

## 市の資料

掲載ページ: 氷見市「家庭ごみの分け方と出し方及びごみ収集計画表」(更新日 2026-04-01)
https://www.city.himi.toyama.jp/gyosei/kurashi/gomi_kankyo/1/3098.html

取得日はすべて 2026-12-14 (JST)。作業環境 (クラウド) から市のサイトに接続できないため、
Kaz さんの手元の Mac から curl で取得した。ファイル名は配布元と同じ。Last-Modified はサーバーの応答ヘッダー。

| ファイル | 中身 (ページのリンクテキスト) | 出典 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---:|---|---|
| `R8gomisyuusyuukeikaku.pdf` | 令和8年度ごみ収集計画表 | https://www.city.himi.toyama.jp/material/files/group/18/R8gomisyuusyuukeikaku.pdf | 154,134 | `92678e29931ccbc0` | 2026-02-19 05:49:36 GMT |
| `65294864.pdf` | 1803氷見市(WEB用) — 冊子「家庭ごみの分け方と出し方」 | https://www.city.himi.toyama.jp/material/files/group/18/65294864.pdf | 6,880,555 | `5ca95f5ba53127c4` | 2019-11-11 07:39:50 GMT |

冊子は平成30年3月版 (調査記録による) で、Last-Modified も 2019 年。品目の分け方の資料で、収集日は収集計画表で見る。

計画表 PDF のテキスト層と転記の照合は `node tools/pdf-extractor/himi/verify.mjs` の照合 B が行う。
