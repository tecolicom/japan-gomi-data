---
code: "16321"
handle: funahashi-vill
name_ja: 舟橋村
status: collected
source_type: pdf
schedule_url: https://www.vill.funahashi.toyama.jp/living_guide_new/05.html
calendar_urls:
  - https://www.vill.funahashi.toyama.jp/living_guide_new/file/garbage-calendar20260415.pdf
verify_sources:
  - 村のページ 05.html (区分と曜日の文章。ペットボトルの第2木曜日が無く、カレンダーと食い違う)
license: proprietary-site
difficulty: 2
granularity: dates
district_unit: 村全体で 1 つの日程。area は ABR の大字
district_count_approx: 17
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 舟橋村 調査記録

村公式「ごみの出し方・分け方」(living_guide_new/05.html) に、令和8年度の収集日カレンダーの PDF がある。
カレンダーは村全体で 1 枚で、地区による違いは無い。凡例 (区分ごとの曜日) と、暦のマスの色の札を組み合わせて読む。

- **収録:** 2026-12-14 に収録済み (1 コース・17 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/funahashi-vill](../../../tools/pdf-extractor/funahashi-vill/)
- **資料:** [research/](research/README.md) (カレンダー PDF 1 本。Kaz さんの Mac から取得)

## 一次ソース

- 村公式「令和8年度 家庭ごみ・資源ごみの収集日」(file/garbage-calendar20260415.pdf、Last-Modified 2026-04-15)
- 担当は住民生活課
- 掲載ページの HTML のコメントに令和5・6年度のカレンダーへのリンクが残っている (取得していない)

## 形式と読み方の罠

- PDF は A3 縦 1 ページに JPEG 画像 1 枚 (1754×2480、150dpi) だけ。文字の層が無いので、暦のマスを色で読む
- 札の色: 可燃 桃色、プラ 白地に水色の枠、不燃 灰青、びん・缶 ペット 青、びん・缶 ペット紙容器 青に黒い太枠 (第4木曜日)、
  古紙類 不燃のマスの下半分に濃い灰色の帯 (奇数月の第3木曜日)、剪定枝 可燃のマスの下に黒い字 (第2・第4月曜日)
- 剪定枝は凡例に無く、暦のマスにだけ出る
- 祝日の休みはマスに札が無いことで表す。5/4 と 9/21 (どちらも月曜の祝日) だけは可燃の札がある
- 5 行の枠に 6 週ある月は、最後の行に 2 日分のマスがある (5月・8月・1月の日曜、8月の月曜「24/31」)。8月の月曜のマスは上下に分かれ、上が 24 日、下が 31 日
- 村のページの文章はペットボトルを第4木曜日とだけ書く。カレンダーは第2・第4木曜日

## 地区の単位

村全体で 1 つの日程 (1 コース)。area は ABR 町字マスターの舟橋村の大字 17。
ABR に読みの無い 5 大字 (二ツ塚・五郎丸・塚越・横沢・白髭) は yomi を付けていない。

## 経緯

- 2026-12-14 調査開始。作業環境 (クラウド) から村のサイトに接続できないため、PDF は Kaz さんの Mac から取得してもらった (toyama-sources ブランチ)
- 2026-12-14 収録 (1 コース・17 area)。規則は凡例の書き写し、休みは暦のマスを色で読んで作り、暦の札と 365 日照合した
