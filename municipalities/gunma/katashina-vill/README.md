---
code: "10443"
handle: katashina-vill
name_ja: 片品村
status: collected
source_type: pdf
schedule_url: https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/index.html
calendar_urls:
  - https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/files/r8gominittei.pdf
verify_sources:
  - koho-yearend
  - jisshi-keikaku
license: proprietary-site
difficulty: 2
granularity: weekday-rules
district_unit: 地区 (1区〜8区。各地区は行政区 = ABR の大字または小字の組)
district_count_approx: 8
yearend: announced
surveyed_at: "2026-12-12"
---

# 片品村 調査記録

令和8年度のごみ・資源の日程表は、スキャンした画像の PDF 1 本だけ。
中身が規則表だけで小さいので、画像の目視転記 (2 系統) で収録できる。

- **収録:** 2026-12-12 に収録済み (8 コース・28 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/katashina-vill](../../../tools/pdf-extractor/katashina-vill/)
- **資料の画像:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 村公式「令和8年度 ゴミ・資源 収集日程表」(gaiyou/kakuka/nourin/files/r8gominittei.pdf)。
  農林建設課のページの環境係の欄からリンクされている (トップの「ごみ」もこのページへ行く)
- A4 2 ページ。1 ページ目に「ゴミステーション収集日程表」(8 地区 × 可燃ゴミ・カン・その他・ビンの曜日規則) と
  「資源収集日程表」(毎月第4土曜、日付 12 個と地区ごとの拠点) がある。2 ページ目は分別表

## 形式と読み方の罠

- 複合機 (RICOH IM C3000) でスキャンした画像 PDF。文字 0・フォント無し・罫線も無い (画像 1 枚ずつ)
- 広報の PDF はテキスト層があるが、pdftotext は Adobe-Japan1 の CMap が無いと読めない。pdfplumber なら読める

## 地区の単位

- 地区 (1区〜8区)。各地区は行政区の組
- 行政区 28 はすべて ABR の大字か小字と同名で、ABR の大字 14 件がすべていずれかの地区に入る

## 祝日・年末年始

- 可燃は祝日休み (月曜の祝日は収集)。カン・その他・ビンは祝日も収集
- 年末年始は「回覧・広報でお知らせします」。広報かたしな 12月号 (kouhou/files/121212WEBPDF.pdf、8 ページ) に別表がある

## 照合に使えるもの

- 広報の年末年始表と「令和8年度片品村一般廃棄物処理実施計画」(収集頻度の表) だけ。日付を並べた別の資料は無い

## ライセンス・オープンデータ

- 収集曜日のオープンデータ・CSV は見当たらない。ライセンス明示なし

## 街のこと

- 可燃ゴミの収集が、地区によって週2日か週3日に分かれる。通年で週3日は 3・4・5区、週2日は 1・2・8区。理由は、見た資料には書かれていない
- 6区 (土出)・7区 (戸倉) だけ、可燃の金曜が 7〜9月のみ (夏の観光期と思われる。理由は資料に無い)

## 経緯

- 2026-12-12 調査。同日収録 (8 コース・28 area)。
  2026-09-22 (国民の休日) は「祝日」に含むかが書かれていないので、1〜4区の可燃を不明とした。
  実施計画は 12/31〜1/3 を収集しないと書くが、広報は 12/31 を通常収集としていて食い違う (広報を正とした)。
  詳細は [meta.yaml](meta.yaml)
- 2026-12-13 調査記録を survey.yaml から この README.md に移した
