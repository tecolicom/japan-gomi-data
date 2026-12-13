---
# 試しに変換した例 (草案。実物は municipalities/tokyo/niijima-vill/survey.yaml のまま)
code: "13363"
handle: niijima-vill
name_ja: 新島村
population: 2339
source_type: pdf
schedule_url: https://www.niijima.com/kurashi/seikatsu/gomi/gomibunbetsu.html
calendar_urls:
  - https://www.niijima.com/kurashi/seikatsu/gomi/files/R8.gomi.pdf
verify_sources: []
license: proprietary-site
difficulty: 3
granularity: weekday-rules
district_unit: 集落（地区）
district_count_approx: 2
yearend: unknown
surveyed_at: "2026-07-18"
---

# 新島村 調査記録

島嶼部。未収録。
一次ソースは村公式の PDF 1 本で、2 集落 (新島地区・式根島地区) の収集曜日が週間グリッドで載っている。

## 一次ソース

- 村公式「ごみと資源物の出し方ルール (一般家庭ごみ用)」PDF (files/R8.gomi.pdf、令和8年度)
- A4 両面 1 ページ。テキスト層あり (pdftotext 成功、10,921 字)
- 旧 URL files/R6.gomi.pdf は HTML エラー (404 相当、拡張子 .pdf だが実体は XML) なので R8.gomi.pdf を使う

## 形式と読み方の罠

- PDF 下部に「日 月 火 水 木 金 土」の週間曜日グリッドがあり、新島地区・式根島地区の 2 集落別に収集曜日を割り当てている
- グリッドが座標依存のレイアウトで、品目セルと曜日の対応をレイアウトから解く必要がある (difficulty 3)
- 分別品目は多数 (燃やすごみ・不燃・金属・電化製品・ガラス陶磁器・缶・ペットボトル・電池・蛍光灯・粗大 等)

## 祝日・年末年始

- 年末年始の休止日は PDF 本文で未確認 (yearend: unknown)

## 照合に使えるもの

- 見つかっていない。収集曜日の CSV・JSON、HTML の表、テキスト版カレンダーは無い (村サイトは PDF 1 本のみ)

## ライセンス・オープンデータ

- ライセンス明示なし (Copyright NIIJIMA Village)

## 街のこと

- 令和7年3月末で指定ごみ袋は廃止
- 焼却施設は新島地区・式根島地区に各 1
- 問合せ: 村役場 民生課 民生係
