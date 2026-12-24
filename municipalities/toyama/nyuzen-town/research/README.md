# 入善町 収録の資料

入善町のごみカレンダーを作るときに見る一次資料の置き場です。

## ライセンスの注意

**町の資料 (PDF) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は入善町にあります。収集日の照合・記録のための引用として、出典を明記して置いています。

## 町の資料

掲載ページ:
- 入善町「集合住宅(アパートなど)のごみ収集日について」(更新日 2025-03-19) https://www.town.nyuzen.toyama.jp/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/3367.html
- 入善町「令和8年度 ごみ、リサイクルカレンダー」(更新日 2026-03-01) https://www.town.nyuzen.toyama.jp/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6667.html

取得日はすべて 2026-12-14 (JST)。作業環境 (クラウド) から町のサイトに接続できないため、
Kaz さんの手元の Mac から curl で取得した。ファイル名は配布元と同じ (下の注記で変えたものを除く)。Last-Modified はサーバーの応答ヘッダー (GMT)。

| ファイル | 中身 (ページのリンクテキスト) | 出典 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---:|---|---|
| `202503shugou.pdf` | 集合住宅別ごみ収集区分一覧表 | https://www.town.nyuzen.toyama.jp/material/files/group/4/202503shugou.pdf | 89,695 | `9aa34936b052861d` | 2025-03-19 01:14:39 |
| `2026nyuzen--a.pdf` | 入善地区A（あいの風とやま鉄道線から国道8号線までの間） | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nyuzen--a.pdf | 2,423,845 | `69f27430e2b265e9` | 2026-02-18 04:16:32 |
| `2026nyuzenB.pdf` | 入善地区B（あいの風とやま鉄道線より海側・国道8号線より山側） | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nyuzenB.pdf | 2,435,028 | `4a6153871eaddedb` | 2026-02-18 03:40:18 |
| `2026uehara.pdf` | 上原地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026uehara.pdf | 2,398,919 | `da373e2f8149095c` | 2026-02-18 03:41:37 |
| `2026aoki.pdf` | 青木地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026aoki.pdf | 2,389,184 | `c26e43cb77172c3b` | 2026-02-18 03:42:23 |
| `2026iino.pdf` | 飯野地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026iino.pdf | 2,389,184 | `c26e43cb77172c3b` | 2026-02-18 03:43:37 |
| `2026kosurido.pdf` | 小摺戸地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kosurido.pdf | 2,441,749 | `4bdd28e054985ac3` | 2026-02-18 03:44:19 |
| `2026araya.pdf` | 新屋地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026araya.pdf | 2,442,609 | `f60ef76fa320f385` | 2026-02-18 03:45:06 |
| `2026kunugiyamaa.pdf` | 椚山地区A | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kunugiyamaa.pdf | 2,441,749 | `4bdd28e054985ac3` | 2026-02-18 04:02:23 |
| `2026kunugiyamab.pdf` | 椚山地区B（椚山4区のあいの風とやま鉄道線から国道8号線までの間） | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kunugiyamab.pdf | 2,423,785 | `ef444aa64ce5a886` | 2026-02-18 04:03:31 |
| `2026yokoyama.pdf` | 横山地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026yokoyama.pdf | 2,431,471 | `e00c5d0e04313bb8` | 2026-02-18 04:04:17 |
| `2026hunami.pdf` | 舟見地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026hunami.pdf | 2,398,848 | `67112be38f3a0f49` | 2026-02-18 04:05:02 |
| `2026nojyu.pdf` | 野中地区 | https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nojyu.pdf | 2,398,848 | `67112be38f3a0f49` | 2026-02-18 04:05:33 |

## 注記

- 次の 3 組はファイルの中身がまったく同じ (SHA-256 一致): 青木と飯野、小摺戸と椚山A、舟見と野中。
- `202503shugou.pdf` は別ページ「集合住宅(アパートなど)のごみ収集日について」(2025-03-19 更新) の資料で、集合住宅がどの収集区分に入るかの一覧。

## 掲載ページと分け方の資料 (追加)

2026-12-14 (JST) に、上と同じく Kaz さんの手元の Mac から curl で取得した (転送はたどらない設定で取り、どれも www.town.nyuzen.toyama.jp から直接 200 だった)。
URL の頭はすべて `https://www.town.nyuzen.toyama.jp`。Last-Modified はサーバーの応答ヘッダー (GMT)。

### HTML

受け取ったバイト列をそのまま保存した (UTF-8)。ファイル名はページ ID のまま。
「ページ更新日」はページ本文の記載。Last-Modified は本文の更新日とは別 (CMS が出し直した時刻と見られる)。

| ファイル | ページ | 出典 | ページ更新日 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---|---:|---|---|
| `6667.html` | 令和8年度 ごみ、リサイクルカレンダー (地区別カレンダーの掲載ページ) | /gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6667.html | 2026-03-01 | 61,155 | `274a18de418018b9` | 2026-11-26 15:26:37 |
| `3367.html` | 集合住宅(アパートなど)のごみ収集日について (`202503shugou.pdf` の掲載ページ) | /gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/3367.html | 2025-03-19 | 58,794 | `b1c264e5c4808b97` | 2026-11-26 15:23:55 |
| `1083.html` | ごみの分け方・出し方 早分かり便利帳 (下の PDF 2 本の掲載ページ) | /gyosei/soshiki/jumin_kankyo/2/1/1083.html | 2024-04-01 | 61,297 | `1496d38fc8a836be` | 2026-11-26 15:28:30 |
| `6653.html` | リチウムイオン電池類の捨て方 | /gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6653.html | 2026-06-19 | 63,727 | `fdb315b07ca7ea9d` | 2026-11-26 15:26:37 |

### PDF

掲載ページ: 「ごみの分け方・出し方 早分かり便利帳」(2024-04-01 更新、`1083.html`)。2024 年版のまま。ファイル名は配布元と同じ。

| ファイル | 中身 (ページのリンクテキスト) | 出典 | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---:|---|---|
| `2024hayawakaribenricyo.pdf` | ごみの分け方・出し方 早わかり便利帳 | /material/files/group/4/2024hayawakaribenricyo.pdf | 10,952,503 | `d50c292bf4222bca` | 2024-03-21 02:19:25 |
| `2024ichiranhyo.pdf` | 「家庭から出るごみの分け方・出し方」一覧表 | /material/files/group/4/2024ichiranhyo.pdf | 952,293 | `326e0b5fb83ecb26` | 2024-03-21 02:19:54 |

## 記事に載せるために切り出した画像

記事の説明に要る部分だけを、上の PDF から切り出したもの (引用)。著作権は入善町にある。

| ファイル | 中身 | 元の PDF |
|---|---|---|
| `2026aoki-08.png` | 青木・飯野地区の 2026 年 8 月の部分 (袋の絵と特別収集の注記) | `2026aoki.pdf` |
