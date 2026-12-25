---
code: "20206"
handle: suwa
name_ja: 諏訪市
status: collected
source_type: pdf
schedule_url: https://www.city.suwa.lg.jp/soshiki/10/80644.html
calendar_urls:
  - https://www.city.suwa.lg.jp/uploaded/attachment/50504.pdf
verify_sources:
  - なし (日付レベルの独立照合ソースは公開されていない。同じ PDF の表を画像で全マス目視して照合)
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: 町内会
district_count_approx: 93
yearend: calendar-explicit
surveyed_at: "2026-12-15"
---

# 諏訪市 調査記録

令和８年度の「家庭ごみ収集カレンダー」冊子 PDF が 1 本。燃やすごみは曜日の表、資源物は第n 曜日 × 4月〜3月の実日付の表。
どちらも文字がテキスト層にあり、pdfplumber の find_tables で表として取れる。

- **収録:** 2026-12-15 に収録済み (10 コース・93 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/suwa](../../../tools/pdf-extractor/suwa/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 市公式「（令和8年度）諏訪市家庭ごみ収集カレンダーについて」(soshiki/10/80644.html)。広報すわ 3 月号に挟み込みで配った冊子と同じもの
- 2 ページ: 燃やすごみ (月・木 / 火・金 / 水) × 町内会。3 ページ: 資源物 (第1・3 / 第2・4 / 第4 × 曜日) × 町内会 × 実日付 (振替収集日は色付きで曜日を添える)

## 形式と読み方の罠

- pdftotext は Adobe-Japan1 の CMap が無いと読めない (pdfplumber は読める)
- 2 ページと 3 ページで町内会の書き方が違う (「大和１・大和２…」と「大和１・２・３・５」)。「弁天１･３」は 1 つの町内会。3 ページの「北小路 1・2」は 2 ページでは「北小路」1 つ

## 地区の単位

- 町内会 (93)。住所 (ABR の町字) と 1 対 1 ではない

## 祝日・年末年始

- 燃やすごみ: 祝日・振替休日も収集。休みは 8/15、12/30〜1/3
- 資源物: 祝日・振替休日、8/12〜15、12/30〜1/3 は休みで、表では別の日に振り替えてある

## 照合に使えるもの

- 日付レベルの別資料は無い。多言語版 PDF は 2025 年度版で資源物のページが画像
- 同じ PDF の表を画像にして全マスを目視 (照合 A・B)

## 収録しないもの

- 草類・剪定木 (燃やすごみの日に別車両で収集。正典語彙なし)
- 大型可燃物・コンテナに入らない大型の金属類・リチウム蓄電池・ボタン電池・家電 4 品目・処理困難物など (ステーションに出せない。持ち込み)。小型家電はコンテナに入れば資源物の日に金属類として出せる

## 未確認の点

- 資源物が月 1 回 (第4月曜) の 8 町内会で、乾電池 (月の第2回目の収集日のみ) を出せる日があるか
- 第2・4金曜の行の 8月第4回を 8/22 (土) に振り替えた理由 (8/28 は祝日でも休みでもない)

## 経緯

- 2026-12-15 調査・収録 (10 コース・93 area)。詳細は [meta.yaml](meta.yaml)
