---
code: "38203"
handle: uwajima
name_ja: 宇和島市
status: collected
source_type: pdf
schedule_url: https://www.city.uwajima.ehime.jp/soshiki/15/gomi-u-shushubi2026.html
calendar_urls:
  - https://www.city.uwajima.ehime.jp/soshiki/15/gomi-u-shushubi2026.html
  - https://www.city.uwajima.ehime.jp/soshiki/15/gomi-y2026.html
  - https://www.city.uwajima.ehime.jp/soshiki/15/gomi-m2026.html
  - https://www.city.uwajima.ehime.jp/soshiki/15/gomi-t2026.html
verify_sources:
  - 市の地区ページの収集日一覧 (HTML の表。町名ごとの曜日・第n)
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: 町名・自治会 (宇和島)、地区 (吉田・津島)、集落 (三間)
district_count_approx: 145
yearend: calendar-explicit
surveyed_at: "2026-12-15"
---

# 宇和島市 調査記録

令和8年度 (2026年4月〜2027年3月) の「ごみ出しカレンダー」が、町名 (自治会) ごとの PDF 118 本で出ている。
PDF は市の 4 地区 (宇和島・吉田・三間・津島) ごとの「家庭ごみの収集日一覧」のページの表からリンクされ、その表自体にも曜日・第n が書いてある。

- **収録:** 2026-12-15 に収録済み (32 コース・145 area。2026-12-17 に一覧に無い本坂下津を足した)。カレンダー PDF を色で読み、市の収集日一覧 (HTML) と全日で照合して説明できない不一致 0、目視 5 か月で不一致 0。
  一覧とカレンダーの食い違いが 3 件 (9/30 の可燃、三浦西の 2 か所) ある。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/uwajima](../../../tools/pdf-extractor/uwajima/README.md)
- **資料の写し:** [research/](research/README.md)

## 一次ソース

- 市公式「家庭ごみの分類と出し方」(soshiki/15/gomi-sutekata.html、生活環境課) から 4 地区のページ「令和8年度 家庭ごみの収集日一覧（○○地区）」(2026-04-01 更新)
- 各ページの表 1 行が町名 (三間は集落の並び)、列が可燃・不燃・びん・缶・ペットボトル (津島は古紙類も)。町名がカレンダー PDF へのリンク
- カレンダーの裏面「家庭ごみの正しい分け方と出し方」は地区ごとの PDF 4 本で別にある (日程は無い。三間の古紙の回収の規則はここ)
- 令和9年度は 2026-12-15 の時点で未公開

## 形式と読み方の罠

- PDF の文字はすべてアウトライン (pdftotext で 0 字)。罫線と月の帯はベクタなので、マスを復元して色でアイコンを読む
- 8 本は 9/30 の燃のアイコンだけ画像で貼ってある (差し替え後の PDF)。画像の色相で読む
- 6 週目は斜線で分けたマスに 2 日が入る
- 「休」は × の印
- 100dpi の全体図では見落とす (2/11 の燃)。目視は拡大して読む

## 地区の単位

- 宇和島は町名・自治会 (「大浦1～2」「伊吹町北通の一部（…）」のように丁目の範囲や一部を書く)。島は島・浦の名
- 吉田・津島は「○○地区」、三間は集落の名を「、」で並べた行
- ABR の町字と名前が一致するのは 55 件、三間の集落名に「三間町」を前に付けると一致するのが 27 件 (yomi は集落名の読み)、表記違いの栄町湊 (ABR は栄町港) が 1 件で、計 83 件。62 件は yomi も machiaza_id も付けていない
- カレンダーの右上の「対象自治会」の欄に、その日程の自治会がすべて並ぶ。一覧に行の無い本坂下津は、この欄 (65720.pdf) にだけある
- 一覧に行があって PDF が無い地区 (戸島・日振島・文京町) と竹ヶ島 (津島の表2) は収録しない

## 祝日・年末年始

- 祝日も収集。1/1・1/2 (吉田・三間・津島は 1/3 も) は「休」
- 蒋淵（大島）・三浦西（尾崎）の 2 か所は 1/1 を 1/4 に振り替え
- 古紙は祝日に延期 (津島はその週の木・金、吉田は翌週)。雨天の延期は収録できない

## 照合に使えるもの

- 市の地区ページの収集日一覧 (規則の表。カレンダーとは別に組まれている)
- カレンダー PDF の目視

## 収録しないもの

- 三間の古紙 (集会所での資源の回収。規則だけで祝日の扱いが資料に無い)
- 粗大ごみ・多量ごみ (持ち込み・許可業者)、拠点回収

## 経緯

- 2026-12-15 調査・収録 (32 コース)。
- 2026-12-17 独立検証 (PR #48 の検証コメント) の指摘で、本坂下津をコース 9 に足し、三間の yomi・古紙の延期の note・meta.yaml の記述を直した (日程は変えていない)。詳細は [meta.yaml](meta.yaml) と [生成器の README](../../../tools/pdf-extractor/uwajima/README.md)
