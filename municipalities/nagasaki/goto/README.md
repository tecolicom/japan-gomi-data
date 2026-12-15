---
code: "42211"
handle: goto
name_ja: 五島市
status: collected
source_type: pdf
schedule_url: https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/20190306131800.html
calendar_urls:
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/01_R8_fukueA.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/02_R8_fukueB.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/03_R8_hantomari.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/04_R8_kabashima.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/05_R8_oushimaakashima.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/06_R8_tomieA.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/07_R8_tomieB.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/08_R8_tamanouraA.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/09_R8_tamanouraB.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/10_R8_miirakuA.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/11_R8_miirakuB.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/12_R8_saganoshima.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/13_R8_kishikuA.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/14_R8_kishikuB.pdf
  - https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/15_R8_naru.pdf
verify_sources:
  - なし (日付レベルの独立照合ソースは公開されていない。同じ PDF の目視サンプルで照合)
license: proprietary-site
difficulty: 2
granularity: dates
district_unit: 地区 (カレンダー 1 本) の町内会
district_count_approx: 15
yearend: calendar-explicit
surveyed_at: "2026-12-15"
---

# 五島市 調査記録

令和8年度の地区別カレンダー PDF が 15 本。日付入りの月表示で、マスに品目名の文字 (テキスト層) と塗り色がある。
文字が取れるので、座標でマスに割り付けて読める。

- **収録:** 2026-12-15 に収録済み (15 コース・193 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/goto](../../../tools/pdf-extractor/goto/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。
調査記録の形式の方針は `docs/drafts/` の草案 (PR #20) を見る。

## 一次ソース

- 市公式「ごみカレンダー」(s038/020/010/010/010/120/20190306131800.html)。
  旧市町 (福江・富江・玉之浦・三井楽・岐宿・奈留) の見出しの下に、地区ごとの町内会の一覧と PDF のリンクが並ぶ
- PDF は A3 横 2 ページ (表 4〜9月、裏 10〜3月)。半泊地区の PDF は福江・岐宿の 2 か所から張られている

## 形式と読み方の罠

- pdfplumber で chars 約 2,400 / rects 約 150 / ページ。品目名は 7.5pt の文字、日の数字は 24.5pt
- pdftotext は Adobe-Japan1 の CMap が無いと読めない (pdfplumber は読める)。pdftoppm の画像にも文字が出ない (pdfplumber の to_image は出る)
- 半泊地区の PDF は文字と矩形が 2 回ずつ描かれている (dedupe_chars で除く)
- 2 区分を 1 つの帯に書くマスは、塗りを左右 2 枚に分けている (幅 22pt 前後の矩形)
- 「24/31」「1/8」のように 2 日を 1 マスに入れた日がある (どれも収集の無い日曜・土曜)

## 地区の単位

- 地区 = カレンダー 1 本 (15)。案内ページは町内会名 (193) を地区ごとに並べる
- 町内会は住所 (ABR の町字) と 1 対 1 ではない

## 祝日・年末年始

- 祝日も収集する。休みは 12/31 (木) と 1/1 (金) だけで、カレンダーに印が無いことで分かる

## 照合に使えるもの

- 日付レベルの別資料は無い。「五島市ごみの手引書」(PDF) は文字が CID のまま読めず、日程も載っていない
- 同じ PDF の品目名と塗り色は全日で一致する (内部照合)

## 収録しないもの

- 粗大ごみ (予約制)

## 未確認の点

- 「分別をしたすべてのごみ」(半泊・黄島・赤島) の内訳。粗大ごみを除く全区分と読んだ
- 資源ごみ2 (発泡スチロール製品) を plastic に当てたこと (上流に相談)

## 経緯

- 2026-12-15 調査・収録 (15 コース・193 area)。詳細は [meta.yaml](meta.yaml)
