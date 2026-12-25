---
code: "16210"
handle: nanto
name_ja: 南砺市
status: collected
source_type: pdf
schedule_url: https://www.city.nanto.toyama.jp/soshiki/shiminkyodo/2/5/6906.html
calendar_urls:
  - https://www.city.nanto.toyama.jp/material/files/group/12/jyouhana2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/tairakamitaira2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/toga2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/inami2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/inokuti2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/fukuno2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/fukumitu2026.pdf
  - https://www.city.nanto.toyama.jp/material/files/group/12/fukunotikubetu.pdf
verify_sources:
  - calendar-legend
  - calendar-star-notes
  - visual-transcript
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: 地域 (7) ごとのカレンダー。地域の中は「燃えるごみの曜日の組 × 不燃・資源の組」で、地区 (町内会・行政区) がどちらかの組に入る
district_count_approx: 54
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 南砺市 調査記録

令和8年度のごみ収集カレンダーは、旧町村の 7 地域ごとの PDF (テキスト層あり) と、福野地域の地区名一覧。
カレンダーは 12 か月の実日付入りで、日付・記号・セルの色を座標で読めば収録できる。地区と組の表だけは縦書きで、画面で読んで書き起こした。

- **収録:** 2026-12-14 に収録 (54 コース・延べ 268 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/nanto](../../../tools/pdf-extractor/nanto/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。

## 一次ソース

- 市公式「令和8年度（2026年度）ごみ収集カレンダー」(市民協働課、soshiki/shiminkyodo/2/5/6906.html、更新日 2026-02-16)
- 地域別 PDF 7 本: 城端・平上平・利賀・井波・井口・福野・福光。上に地区と組の表と凡例、下に 2026年4月〜2027年3月のカレンダー
- 福野地域 地区別一覧表 (fukunotikubetu.pdf): 地区名・行政区名・燃えるごみの曜日。Last-Modified 2025-03-13 の前年版だが、令和8年度の福野のカレンダーが燃えるごみの日を「前年と同じ曜日に収集します。」と書く

## 形式と読み方の罠

- 作業環境 (クラウド) から市のサイトに接続できない。PDF は 2026-12-14 に手元の Mac から取得した
- pdftotext は Adobe-Japan1 の CMap が無い環境で読めない。pdfplumber なら文字と塗りつぶし色が取れる
- 燃えるごみの曜日は、城端・平上平・利賀・福光・井口ではセルの色で示され、記号が無い。井波・福野は色が無く、地区の曜日で決まる
- 地区の表は縦書き・重なりがあり、機械で取ると文字の順が崩れる (利賀の小字、城端の金戸団地)
- 福光の「燃えないごみと資源ごみ」は月ごとの日付の表で、赤文字が祝日等の振替日
- 利賀の「プラ収集日」はセルに記号が無く、凡例にだけ書かれている

## 地区の単位

- 地域 (7) ごとに組が違う。同じ名前の町内会が地域をまたいである (栄町・末広町・西町・新町・東町・今町 など)
- area は地区の表の名前で、ABR の大字と完全に一致したもの (118) にだけ読みと町字 ID を付けた

## 祝日・年末年始

- カレンダーに「収集休み」と★注記 (振替) が書き込まれている。井波は「可燃物は祝日も通常通り」、井口は「祝日もカレンダーに色がついている日は収集」
- 年末年始: 城端・平上平・利賀・福光は 12/29 まで・1/4 から、井波・福野は 12/30 まで・1/4 から、井口は 1/4 から
- 平・上平は「降雪期は収集を中止する場合も」とある (事前に分からないので収録しない)

## 照合に使えるもの

- 日付を並べた別の公式資料は無い。カレンダーの凡例 (第 n 曜日の文)・★注記・PDF の目視で照合した (meta.yaml)

## ライセンス・オープンデータ

- 収集日のオープンデータは見当たらない。ライセンス表示なし

## 資料から決められない点

- 城端の理休・細木は「収集日が同じ地区」の表で A と C の両方に載る
- 城端の今町・なんと城信前通り・西横町は燃えるごみの表にあるが、不燃・資源の表に無い
- 城端の大工町・新町は不燃・資源の表に「（本通り）」しか無い
- 福光の西町住宅は燃えるごみの表に無い (西町として扱った)。「西町の一部」がどこかは資料に無い
- 利賀 B の 9/23 の資B は★注記で 9/30 に移るが、同じ日のプラの扱いは書かれていない。プラも 9/30 に移したと読んだ (推測)

## 街のこと

- 燃えるごみの収集が、地区によって週2日か週3日に分かれる。週3日は福野地域の一部 (22 地区) だけで、ほかの 246 地区は週2日。理由は、見た資料には書かれていない

## 経緯

- 2026-12-14 調査・収録 (54 コース・延べ 268 area)
