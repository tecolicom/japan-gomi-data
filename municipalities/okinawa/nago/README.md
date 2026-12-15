---
code: "47209"
handle: nago
name_ja: 名護市
status: collected
source_type: pdf
schedule_url: https://www.city.nago.okinawa.jp/kurashi/2018071900929/
calendar_urls:
  - https://www.city.nago.okinawa.jp/kurashi/2018071900929/file_contents/_9326_marked.pdf
verify_sources:
  - なし (日付の入った資料は公開されていない。同じ冊子の地区別ページ (別の組版) と、一覧の 2 回読みで照合)
license: proprietary-site
difficulty: 4
granularity: weekday-rules
district_unit: 地域 (行政区。一部は丁目・道路で分割)
district_count_approx: 66
yearend: separate-notice
surveyed_at: "2026-12-15"
---

# 名護市 調査記録

「名護市ごみの分け方・衛生情報ハンドブック」(令和7年4月7日より適用) の画像 PDF が唯一の一次ソース。
地域 × 地区 (A〜E) × 6 区分の曜日一覧があり、日付の入ったカレンダーは無い。

- **収録:** 2026-12-15 に収録済み (5 コース・66 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/nago](../../../tools/pdf-extractor/nago/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 市公式「ごみの分け方」(kurashi/2018071900929/) に張られたハンドブック PDF (5.75MB)
- 34〜35 ページ「地区別ごみ収集一覧」、38〜42 ページ 地区 A〜E ごとの曜日表 (同じ規則の別の組版)
- 年末年始は別のお知らせ (HTML) で告知される

## 形式と読み方の罠

- 複合機のスキャン (Canon iPR V800)。文字は 0 で、OCR を使わず目視で転記した
- 地区ページは横向き (90° 回して読む)
- 1 つの地域が丁目・番地・道路 (県道84号線・国道329号) で 2〜3 地区に分かれる

## 地区の単位

- 地区 A〜E (5)。一覧の行は地域 66

## 祝日・年末年始

- 祝日の扱いは記載が無い (不明 → unknown_periods)。慰霊の日 (6/23) も同じ
- 年末年始: 12/31 まで通常、1/1〜1/3 休止、1/4 から通常 (2026-12 のお知らせ)

## 照合に使えるもの

- 日付の入った資料は無い
- 同じ冊子の地区ページ (曜日表と見出しの地域名) と、一覧の 2 回読み

## 収録しないもの

- 粗大ごみ (予約制)

## 未確認の点

- 収録期間: ハンドブックに終わりが無く、令和8年度として展開した
- 祝日・慰霊の日の収集の有無
- E 地区 (オーシッタイ) の「水曜日」が毎週か (燃えないごみなどは他地区では月 2 回)
- C 地区ページの見出しに「字名護」が無い (一覧では C 地区)

## 経緯

- 2026-12-15 調査・収録 (5 コース・66 area)。詳細は [meta.yaml](meta.yaml)
