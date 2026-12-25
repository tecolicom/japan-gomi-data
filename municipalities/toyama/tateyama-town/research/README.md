# 立山町 収録の資料

立山町のごみカレンダーを作るときに見る一次資料の置き場です。

## ライセンスの注意

**町の資料 (PDF) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は立山町にあります。収集日の照合・記録のための引用として、出典を明記して置いています。

## 町の資料

掲載ページ:
- 立山町「令和8年度ごみ・資源物収集カレンダーについて」(更新日 2026-04-01) https://www.town.tateyama.toyama.jp/benrinaservice/gomi_recycle/11956.html

取得日はすべて 2026-12-14 (JST)。作業環境 (クラウド) から町のサイトに接続できないため、
Kaz さんの手元の Mac から curl で取得した。ファイル名は配布元と同じ (下の注記で変えたものを除く)。Last-Modified はサーバーの応答ヘッダー (GMT)。

| ファイル | 中身 (ページのリンクテキスト) | 出典 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---:|---|---|
| `R8calender.pdf` | 令和8年度ごみ・資源物収集カレンダー | https://www.town.tateyama.toyama.jp/material/files/group/5/R8calender.pdf | 459,161 | `e2a3b1c20e3b4278` | 2026-03-09 08:04:19 |
| `20241017risutover2.pdf` | 不燃ごみ毎月収集集落リスト（R6.10.17時点） | https://www.town.tateyama.toyama.jp/material/files/group/5/20241017risutover2.pdf | 60,889 | `abc66ea37d6c9fca` | 2025-01-22 05:23:59 |

## 注記

- `20241017risutover2.pdf` は同じページの資料。不燃物と小型家電は原則 2 か月に 1 回だが、希望した集落は毎月第4水曜日に収集する、とページにあり、その集落の一覧。

## 掲載ページと分け方の資料 (追加)

2026-12-14 (JST) に、上と同じく Kaz さんの手元の Mac から curl で取得した (転送はたどらない設定で取り、どれも www.town.tateyama.toyama.jp から直接 200 だった)。
URL の頭はすべて `https://www.town.tateyama.toyama.jp`。Last-Modified はサーバーの応答ヘッダー (GMT)。
HTML は受け取ったバイト列をそのまま保存した (UTF-8)。ファイル名はページ ID のまま。「ページ更新日」はページ本文の記載で、
Last-Modified とは別 (CMS が出し直した時刻と見られる)。

| ファイル | 中身 | 出典 | ページ更新日 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---|---:|---|---|
| `11956.html` | 令和8年度ごみ・資源物収集カレンダーについて (`R8calender.pdf` などの掲載ページ) | /benrinaservice/gomi_recycle/11956.html | 2026-04-01 | 44,836 | `e2c45a8e94952faa` | 2026-12-04 03:53:55 |
| `2748.html` | ごみの出し方と注意事項 (下の PDF の掲載ページ) | /benrinaservice/gomi_recycle/2748.html | 2026-04-01 | 47,678 | `4b979aa171b632a6` | 2026-12-04 03:52:38 |
| `R8wakekata_dashikataA2.pdf` | 【令和8年3月作成】「家庭ごみと資源物(リサイクル)の分け方・出し方」(表)/ごみの分別表(裏)A2版 (`2748.html` のリンクテキスト) | /material/files/group/5/R8wakekata_dashikataA2.pdf | — | 2,626,091 | `61e4034eb33fb8c7` | 2026-04-02 03:23:14 |

`2748.html` には同じ資料の A4 版 (R8wakekata_dashikataA4.pdf) もあるが取得していない。
