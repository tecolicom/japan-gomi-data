---
code: "16207"
handle: kurobe
name_ja: 黒部市
status: in-progress
source_type: pdf
schedule_url: https://www.city.kurobe.toyama.jp/category/page.aspx?servno=45617
calendar_urls:
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050018.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050019.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050020.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050021.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050022.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050023.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050024.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050025.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050026.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050027.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050028.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050029.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050030.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050031.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050032.pdf
verify_sources:
  - 各地区カレンダー PDF の曜日規則の文 (「毎週火・金曜日」など。日付のマスとは別の表現)
  - 黒部市ごみガイドブック (令和8年3月24日改訂) 050360.pdf
license: proprietary-site
granularity: dates
district_unit: 地区 (振興会の 15 地区。生地・石田・田家・村椿・大布施・三日市・前沢・荻生・若栗・東布施・宇奈月温泉・内山・音沢・愛本・下立・浦山)
district_count_approx: 15
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 黒部市 調査記録

令和8年度 (2026-04〜2027-03) の「家庭ごみ・資源物の収集カレンダー」が地区ごとに 15 本の PDF で公開されている
(ページ更新 2026-03-02)。調査中。

## 一次ソース

- 「令和８年度 家庭ごみ・資源物の収集カレンダー」(servno=45617)。地区名を選ぶとその地区の PDF が開く
- 地区: 生地・石田・田家・村椿・大布施・三日市・前沢・荻生・若栗・東布施・宇奈月温泉・内山・音沢 (1 本)・愛本・下立・浦山
- 区分は 4 つ: もやせるごみ / 資源物 (ビン・缶類、ペットボトル、古紙類) / ビニ・プラ (ビニール・プラスチック、ゴム類) /
  金属・粗大 (金属類・陶器・粗大ごみ類)
- 三日市の PDF には「毎週火・金曜日」「毎月第1・3・4・5木曜日」「毎月第2木曜日」「毎月第3火曜日・第1土曜日」の文がある
  (どの文がどの区分かは要確認)。発行は「三日市保健衛生組合・黒部市」

## 形式と読み方の罠

- **作業環境から市のサイト (www.city.kurobe.toyama.jp) に直接つながらない** (2026-12-14)。
  ブラウザでは開ける。原本はリポジトリ管理者の Mac から取得して research/ に置いてもらう

## 祝日・年末年始

- (調査中)

## 照合に使えるもの

- 地区 PDF の曜日規則の文と、日付のマスとを突き合わせられる見込み
- 収集日のオープンデータは無い (市のオープンデータは福祉避難所・Wi-Fi・人口・バス GTFS のみ。2026-12-14 確認)

## ライセンス・オープンデータ

- ライセンス明示なし

## 街のこと

- 「ごみ」と「資源物」のページ (servno=692): 資源物は原則月 2 回、宇奈月地域は月 1 回でビン類・缶類のみ、
  新聞・雑誌は黒部地域のみ収集
- 処理は新川広域圏事務組合 (もやせる = エコぽ～と、もやせない = 宮沢清掃センター)
