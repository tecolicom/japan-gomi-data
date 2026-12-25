---
code: "38201"
handle: matsuyama
name_ja: 松山市
status: collected
source_type: pdf
schedule_url: https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.html
calendar_urls:
  - https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.files/2026bancho.pdf
  - https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.files/2026futagami.pdf
verify_sources:
  - 外国語版「ごみ収集曜日一覧表」英語版 2025English2.pdf (令和7年 2025-05-30 版、別組版・テキスト層あり。全 43 地区の曜日・第n の表)
  - 韓国語・中国語・ベトナム語版 (同じ表。今回は照合に使っていない)
  - 地区別 PDF のマスごとの色のアイコン (同じ PDF の別の道)
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: ごみカレンダー地区 (町別地区検索一覧で町名・丁目 → 地区)
district_count_approx: 43
yearend: calendar-explicit
surveyed_at: "2026-12-15"
---

# 松山市 調査記録

令和8年度 (2026-04〜2027-03) の地区別ごみカレンダー PDF が 43 本ある。
1 本が 1 地区 (いくつかの地区をまとめた本もある) で、12 か月を 1 日 1 マスで載せ、マスに品目名を文字で書いている。

- **収録:** 2026-12-15 に収録済み (43 コース・727 area)。マスの文字とアイコンの色の照合で不一致 0、英語版の曜日一覧表と 10,566 枠で不一致 0。
  運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/matsuyama](../../../tools/pdf-extractor/matsuyama/README.md)
- **資料の写し:** [research/](research/README.md)

## 一次ソース

- 市公式「ごみカレンダー」(kurashi/gomi/dashikata/gomicalender/) の「地区別ごみカレンダー（令和8年度（2026年度））」に地区別 PDF 43 本
- 町名 → 地区は「町別地区検索一覧」(chikukensaku-a.html〜chikukensaku-yarawa.html の 8 ページの HTML 表。住所・カナ・ごみカレンダー地区・粗大ごみ申込区分)
- 外国語版「ごみ収集曜日一覧表」(英語・韓国語・中国語・ベトナム語) は全地区の曜日・第n を 1 枚にした表。令和7年版のまま

## 形式と読み方の罠

- InDesign 製でテキスト層あり。この環境の pdftotext は CMap (Adobe-Japan1) が無く読めない。pdfplumber で読む
- 日の数字が白の縁取りと色の塗りで 2 回描かれていて、テキストでは「1100」のように二重に出る
- 6 週目のある月は 5 段目のマスを斜線で割り、10pt の日付と 5pt の品目名を入れる
- 野忽那地区の 4 か月だけ品目名のフォントが違う
- 品目名は日付の真下の文字。隣のマスとくっついて 1 行に見えることがあるので、1 文字ずつマスに割り当てる

## 地区の単位

- ごみカレンダー地区 (本土 33・中島地域 10)。町名・丁目で引く
- 64 の町が 2 つ以上の地区に分かれていて、表は「旭町（1）」「旭町（2）」としか書かず境を載せない (清掃課に問い合わせ)
- 中島地域の町名は表に無く、地区名がそのまま大字

## 祝日・年末年始

- 祝日も収集。休みはカレンダーに「休止」とある日だけ (2026-10-07 松山地域の秋祭り、2026-10-12 北条地域の秋祭り、2027-01-01〜03)
- 年末年始はカレンダーにそのまま載る (12/31 は収集)

## 照合に使えるもの

- 英語版「ごみ収集曜日一覧表」(別組版・テキスト層あり。ただし 1 年古い令和7年版)
- 地区別 PDF の各マスの色のアイコン (文字と別の道だが同じ PDF)

## 収録しないもの

- 本土の粗大ごみ (申込制の戸別収集)
- 令和9年4月からの分別変更 (収録期間の外)

## 経緯

- 2026-12-15 調査・収録 (43 コース)。詳細は [meta.yaml](meta.yaml) と [生成器の README](../../../tools/pdf-extractor/matsuyama/README.md)
