---
code: "38422"
handle: uchiko-town
name_ja: 内子町
status: collected
source_type: pdf
schedule_url: https://www.town.uchiko.ehime.jp/soshiki/10/145277.html
calendar_urls:
  - https://www.town.uchiko.ehime.jp/uploaded/life/145277_324783_misc.pdf
  - https://www.town.uchiko.ehime.jp/uploaded/life/145277_324784_misc.pdf
  - https://www.town.uchiko.ehime.jp/uploaded/life/145277_324785_misc.pdf
  - https://www.town.uchiko.ehime.jp/uploaded/life/145277_324786_misc.pdf
  - https://www.town.uchiko.ehime.jp/uploaded/life/145277_324787_misc.pdf
verify_sources:
  - 無し (日程表と別に日付や曜日を並べた町の公開資料は見つからなかった。同じ PDF を pdftotext と目視で読み直して照合)
license: proprietary-site
difficulty: 2
granularity: dates
district_unit: 区・自治会・集落 (自治センター管内ごとの表の対象地区の欄)
district_count_approx: 88
yearend: calendar-explicit
surveyed_at: "2026-12-15"
---

# 内子町 調査記録

令和8年 (2026年1月〜12月) の「ごみ収集日程表」が、自治センター管内 (内子・内子東・大瀬・五十崎・小田) ごとの PDF 5 本で出ている。
A3 1 枚に、生ごみ・燃えるごみの曜日の表と、資源ごみ・燃えないごみの 12 か月の日付の表がある。

- **収録:** 2026-12-15 に収録済み (26 コース・88 area)。独立照合なし。資源の表の全日付が「第n○曜日」と ※ の注記どおりであることを確かめ、pdftotext での読み直しと目視で照合して不一致 0。
  運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/uchiko-town](../../../tools/pdf-extractor/uchiko-town/README.md)
- **資料の写し:** [research/](research/README.md)

## 一次ソース

- 町公式「令和８年　ごみ収集日程表」(soshiki/10/145277.html、環境政策室、2025-12-24 更新) に管内ごとの PDF 5 本
- 暦年 (1月〜12月) の表。令和9年版は 2026-12-15 に公開された (同じページ。PDF の URL は変わらず中身が差し替わった)。このデータは令和8年版で、令和9年版は未収録
- 「ごみの分別について」のページに分別辞典・ごみの出し方の PDF がある (品目と出し方。日程は無い)

## 形式と読み方の罠

- テキスト層あり。pdfplumber の `find_tables()` で表がそのまま取れる
- 右上 (または右下) の「お問い合わせ」の囲みに休業日 (5月5日・8月15日・年末年始) が書いてあり、表と紛れる。その範囲を除いて読む
- 資源の表の地区の行と ※ の注記が同じ行に続くことがある (池田自治会)
- 全角・半角の数字が混ざる (「１月 2 日」)

## 地区の単位

- 内子は区 (1〜22区)、大瀬・五十崎は自治会 (と集落)、内子東・小田は集落の名
- 表ごとに地区のまとめ方が違う (燃えるごみと資源で別のまとまり)。組み合わせで 26 コース
- 「中町通り沿い」「生ごみ収集区域」「立川中央国道56号沿い」の範囲は町の資料に無い
- 区・自治会と住所 (大字) の対応も資料に無い

## 祝日・年末年始

- 祝日も収集。休みは表の「収集しない日」の日だけ (1/1・1/2・1/3・5/5・8/15・12/31 のうち、その曜日のもの)
- 資源の日が休みに当たる月は ※ で 1 週ずらす・別の日にする

## 照合に使えるもの

- 独立の資料は無い
- 同じ PDF を pdftotext (別エンジン) と目視で読み直したもの

## 収録しないもの

- 粗大ごみ (申込制)、クリーンセンターへの持ち込み

## 経緯

- 2026-12-15 調査・収録 (26 コース)。詳細は [meta.yaml](meta.yaml) と [生成器の README](../../../tools/pdf-extractor/uchiko-town/README.md)
