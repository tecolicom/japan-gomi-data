---
code: "04100"
handle: sendai
name_ja: 仙台市
status: collected
source_type: html
schedule_url: https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran.html
calendar_urls:
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran-a.html
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran-m.html
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran-w.html
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran-t.html
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran-i.html
verify_sources:
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/documents/01_aoba.pdf
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/documents/02_miyagino.pdf
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/documents/03_wakabayashi.pdf
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/documents/04_taihaku.pdf
  - https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/documents/05_izumi.pdf
license: proprietary-site
difficulty: 2
granularity: weekday-rules
district_unit: 住所 (町名・番地の範囲)
district_count_approx: 929
yearend: separate-notice
surveyed_at: "2026-12-15"
---

# 仙台市 調査記録

市公式「収集曜日一覧」の区別 HTML (5 区) が、住所ごとの 4 区分の曜日を表で載せている。
同じ内容の区別 PDF (令和7年7月1日) が別にあり、照合の相手に使えた。

- **収録:** 2026-12-15 に収録済み (92 コース・929 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/html-extractor/sendai](../../../tools/html-extractor/sendai/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 収集曜日一覧 (区別 HTML、2026-09-25 更新)。列: カナ・住所・家庭・プラ・缶・びん・紙類
- 年末年始は別のお知らせ (区分・曜日ごとの年末最後・年始最初の収集日)
- 祝休日も収集する (各区分の出し方ページ)

## 形式と読み方の罠

- 青葉区の「大手町（上記以外）」の行だけ、HTML の末尾に空のマスが 3 つある
- 区別 PDF は宮城野区・若林区の 1 ページ目で pdfplumber の find_tables が表を見つけない (罫線から格子を組み立てて読む)
- PDF と HTML で住所の書き方が 13 行違う (行の分け方、「ケ/ヶ」「ノ/ﾉ」、全角数字)。ほかに PDF にだけある行が 2 つ (若林区「鶴代町 家庭ごみ集積所なし」「六丁目字細谷・字赤沼」)

## 地区の単位

- 住所の行 (929)。番地の範囲や「上記以外」で 1 つの町名が複数のコースに分かれる

## 祝日・年末年始

- 祝休日も収集
- 年末年始: お知らせの年末最後・年始最初の間が休み。紙類 1・3 金曜地区は 1/1 の代わりに 1/29

## 照合に使えるもの

- 区別 PDF (令和7年7月1日、別の組版) と全行照合

## 収録しないもの

- 粗大ごみ (申込制)、臨時ごみ

## 未確認の点

市に確認していない (area / 規則の note と meta.yaml に書いた):

- 太白区 茂庭1～2丁目のプラスチック資源: HTML は金曜、PDF は火曜 (HTML に従った)。9/24 以前も金曜だったかも不明
- 収録期間: 一覧に期限が無く、令和8年度として展開した

## 経緯

- 2026-12-15 調査・収録 (92 コース・929 area)。詳細は [meta.yaml](meta.yaml)
