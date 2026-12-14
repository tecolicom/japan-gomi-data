---
code: "16206"
handle: namerikawa
name_ja: 滑川市
status: surveying
source_type: pdf
schedule_url: https://www.city.namerikawa.toyama.jp/gomi_search/8232.html
calendar_urls:
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_higashi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_nishi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_hama.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_hayatsuki.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_kita.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_higashikadumi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_naka.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_nishikadumi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_yama.pdf
verify_sources: []
license: proprietary-site
granularity: dates
district_unit: 9 地区 (自治会・町内会をまとめたもの。住所ではない)
district_count_approx: 9
surveyed_at: "2026-12-14"
---

# 滑川市 調査記録

令和8年度の「地区別ごみ収集カレンダー」PDF が 9 地区ぶんある (市公式 ページID 8232、更新日 2026-02-18)。
自治会・町内会がどの地区に入るかは別ページ「滑川市の地区について」(ページID 8230、更新日 2023-08-10) の対応表にある。

## 一次ソース

- 市公式「地区別ごみ収集カレンダー」(gomi_search/8232.html) に令和8年度・令和7年度の PDF が地区ごとに 9 本ずつある。
  令和8年度は各 1.7〜1.8MB で、令和7年度 (各 450〜520KB) より大きい
- 地区と自治会・町内会の対応表は gomi_search/8230.html (担当は市民課)。
  表の下に「※住所ではありませんのでご注意ください。」とある

## 形式と読み方の罠

- (PDF 取得後に書く)
- 「町内会・自治会別収集日検索」(gomi_search/chikubetushushubi/2957.html) は家庭ごみの品目検索と同じ画面で、
  50 音の検索結果は空 (2026-12-14 にブラウザで「あ」を開いて確認)。収集日の情報源にならない

## 地区の単位

9 地区 (滑川東・滑川西・浜加積・早月加積・北加積・東加積・中加積・西加積・山加積)。
各地区に自治会・町内会が属する。対応表の写しは [research/chiku.md](research/chiku.md)。

## 経緯

- 2026-12-14 調査開始。作業環境 (クラウド) から市のサイトに接続できないため、PDF は Kaz さんの Mac から取得してもらう
