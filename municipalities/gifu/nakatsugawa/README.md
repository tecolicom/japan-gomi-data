---
code: "21206"
handle: nakatsugawa
name_ja: 中津川市
status: collected
source_type: pdf
schedule_url: https://www.city.nakatsugawa.lg.jp/life/garbage/1/7763.html
calendar_urls:
  - https://www.city.nakatsugawa.lg.jp/material/files/group/56/R8nakatsutiku.pdf
  - https://www.city.nakatsugawa.lg.jp/material/files/group/56/R8keihokutiku.pdf
verify_sources:
  - 英語版カレンダー 804eigoban.pdf (別組版・テキスト層あり。全地区の同じ表)
  - 中国語版 805chugokugoban.pdf・ポルトガル語版 806porutogarugoban.pdf (テキスト層あり。今回は照合に使っていない)
  - 年末年始業務のご案内 (HTML)
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: 年間表の地区の欄 (自治会の区・地区名の列挙)
district_count_approx: 19
yearend: announced
surveyed_at: "2026-12-12"
---

# 中津川市 調査記録

令和8年度の年間表 PDF は中津地区・恵北地区の 2 本。
日本語版は文字がすべてアウトライン (図形) で、日の数字も曲線になっている。
英語・中国語・ポルトガル語版にはテキスト層がある。

- **収録:** 2026-12-12 に収録済み (19 コース)。英語版 PDF (テキスト層あり) と全日照合して不一致 0。
  運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/nakatsugawa](../../../tools/pdf-extractor/nakatsugawa/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 市公式「ごみ収集日・ごみの出し方」(life/garbage/1/7763.html) に、令和8年度の年間表 PDF が中津地区・恵北地区の 2 本と、
  英語・中国語・ポルトガル語版がある
- 日本語版は 1 ページの年間表
- 燃えないごみ・資源ごみ等は、月 1 回の日付をマスに列挙している。燃えるごみは曜日 (月・木 / 火・金、祝日も収集)

## 形式と読み方の罠

- 日本語版は pdfplumber で chars 0 / rects 約 1,270 / curves 約 5,000。文字がすべてアウトラインで、日の数字も曲線。
  字形を目でラベルした見本と比べて読んだ
- 英語・中国語・ポルトガル語版はテキスト層あり (chars 1,800〜2,400) で、全地区を 1 枚に収める
- ごみの出し方リーフレット (日本語版) は画像 876 枚でテキスト無し。英語版はテキストあり
- ごみ出し検索ナビ (garbage_search) は品目検索。地区別収集日検索のページも品目検索の画面だった

## 地区の単位

- 年間表の地区の欄 (自治会の区・地区名の列挙)
- 中津地区の市街地の地区は自治会の区名で書かれ、住所 (町字) とは対応しない

## 祝日・年末年始

- 燃えるごみは祝日も収集
- 年末年始の燃えるごみは、毎年 12 月の「年末年始業務のご案内」と PDF の表に載る

## 照合に使えるもの

- 英語版カレンダー 804eigoban.pdf (別組版・テキスト層あり。全地区の同じ表)
- 中国語版・ポルトガル語版 (テキスト層あり。今回は照合に使っていない)
- 年末年始業務のご案内 (HTML)

## 収録しないもの

- 大型ごみは申込制
- ステーションでない場所 (加子母・蛭川の有害ごみ、付知町のリサイクル倉庫) の日がある

## 経緯

- 2026-12-12 Phase 1 調査
- 2026-12-12 収録 (19 コース)。詳細は [meta.yaml](meta.yaml) と [生成器の README](../../../tools/pdf-extractor/nakatsugawa/README.md)
- 2026-12-13 調査記録を survey.yaml から この README.md に移した
