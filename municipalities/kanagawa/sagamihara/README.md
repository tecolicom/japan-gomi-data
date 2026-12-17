---
code: "14150"
handle: sagamihara
name_ja: 相模原市
source_type: html
schedule_url: https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008306.html
calendar_urls:
  - https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008307.html
  - https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008308.html
  - https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008309.html
verify_sources:
  - booklet-202610
  - yearend-r8
license: proprietary-site
difficulty: 2
granularity: weekday-rules
district_unit: 町名・大字 (一部は字・丁目・番地で分かれる。区またぎの町は「（緑区のみ）」のように区を添える)
district_count_approx: 126
yearend: announced
surveyed_at: "2026-12-17"
---

# 相模原市 調査記録

政令市 (緑区・中央区・南区)。収集曜日は区ごとの HTML 表 3 ページにある。
**令和8年10月1日に分け方と収集曜日の一部が変わった**ので、それより前の資料 (冊子の令和7年3月版、
家庭ごみ分別サイトの一覧) は使えない。

- **収録:** まだ。一次ソースの HTML をこの環境から取得できないため、取得待ち (下記)
- この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる

## 一次ソース

- 市公式「地域別収集曜日」(ページ番号 1008306) から区別の 3 ページへ。
  緑区 1008307・中央区 1008308・南区 1008309。3 ページとも最終更新 令和8年11月26日
- 表は五十音の見出しごとに分かれていて (緑区 22 表・中央区 19 表・南区 18 表)、
  列は「町名・大字 / 資源 / プラスチック / ペットボトル・有害ごみ / 燃やすしかないごみ（一般ごみ） / 所管事業所」
- 行数は緑区 53・中央区 42・南区 31、計 126 行 (WebFetch の要約モデルが数えた値。生の HTML で数え直す)
- 燃やすしかないごみは週 2 回 (月・木 / 火・金 / 水・土 の 3 コース)。資源・プラスチック・
  ペットボトル・有害ごみはそれぞれ週 1 回、燃やすしかないごみの日を除く曜日

## 形式と読み方の罠

- 町名に区分の注記がある: 「太井（金丸、根本以外）」「川尻（小松、城北、中沢）」「中野（金丸）」のように字で分かれる行、
  「下九沢（緑区のみ）」「田名（緑区のみ）」「大野台（中央区のみ）」のように区をまたぐ町、
  淵野辺・淵野辺本町のように丁目・番地で分かれる行がある
- 夜間戸別収集の地区がある (各ページの【注】)。燃やすしかないごみを夜間に戸別で収集し、
  ほかの区分は表の曜日の午前中に戸別収集する。対象は「〜の一部」とだけ書かれ、範囲は 1008310 のページにある
  - 緑区: 橋本3丁目・6丁目の一部 (水・土の夜間)
  - 中央区: 鹿沼台1・2丁目、上溝3〜7丁目、相模原1〜5丁目、淵野辺3〜5丁目の一部 / 矢部2・3丁目の一部 (水・土の夜間)
  - 南区: 相模大野3・5・6丁目、相南4丁目、相武台1丁目、東林間4〜6丁目、松が枝町の一部
- 家庭ごみ分別サイト (gomi.city.sagamihara.kanagawa.jp) の町名一覧は 10 月の変更前の列 (一般ごみ・乾電池・資源・容器包装プラ) のまま。
  川尻の行などが市の現行ページと違うので、照合にも使わない

## 祝日・年末年始

- 祝日も収集する。「地域別収集曜日」のページは「収集日が祝日等のときも収集します（1月1日を除く）」、
  冊子とよくある質問は「12月31日～1月3日は除く」
- 令和8年度の年末年始は「令和8年度 年末年始 ごみ収集などのお休み期間について」(kurashi/1026489/recycle/1026492/1026380.html、
  最終更新 令和8年11月26日) に、資源・プラスチック・ペットボトル・有害ごみ・燃やすしかないごみとも
  12月31日（木）～1月3日（日）休み、1月4日（月）から再開とある
- 令和7年度は一般ごみ 12/31〜1/2、資源・容器包装プラ 12/31〜1/4 が休みだった (よくある質問)。年度で変わる

## 照合に使えるもの

- 冊子「資源とごみの日程・出し方」令和8年10月版 (_page_/001/008/347/nittei_202610.pdf、11.5 MB) の
  P38・39「収集曜日一覧」。HTML とは別の組版で、列は同じ 4 区分。WebFetch で見た限り
  「相原 水 火 金 月・木」など HTML と同じ値 (全数は未確認)
- 日付を並べたカレンダーは市が出していない (曜日規則だけ)

## 先行事例

- 市の公式アプリ「シゲンジャーSearch」(ごみ分別アプリ) がある。第三者の配信基盤のデータは方針で使わない
- 市のオープンデータとして収集曜日の CSV は見つからなかった (2026-12-17 に検索)
- 同じ県の政令市の横浜・川崎は市公式の HTML 表から収録済み (`tools/html-extractor/yokohama`, `kawasaki`)。
  相模原も同じ型 (区別 HTML 表 + 冊子 PDF で照合) で作れる見込み

## 取得できなかったもの

この作業環境 (クラウド) からは www.city.sagamihara.kanagawa.jp に接続できない (プロキシで 403)。
WebFetch の要約では読めるが、行の取りこぼしがあった (緑区を五十音の行ごとに書き出させると、与瀬・千木良・西橋本など少なくとも 9 行が抜けた) ので、生成の入力には使えない。
次の資料を別の環境で取得して `research/` に置けば、横浜・川崎と同じ型で抽出できる。

| 資料 | URL |
|---|---|
| 緑区の収集曜日 | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008307.html |
| 中央区の収集曜日 | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008308.html |
| 南区の収集曜日 | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008309.html |
| 地域別収集曜日 (共通の注意・祝日) | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008306.html |
| 夜間収集地区 | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008310.html |
| 令和8年度 年末年始 | https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026492/1026380.html |
| 冊子 令和8年10月版 (照合用) | https://www.city.sagamihara.kanagawa.jp/_res/projects/default_project/_page_/001/008/347/nittei_202610.pdf |
| 変更のチラシ (令和8年10月) | https://www.city.sagamihara.kanagawa.jp/_res/projects/default_project/_page_/001/034/645/chirashi_2026.pdf |
