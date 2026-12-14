---
code: "16342"
handle: nyuzen-town
name_ja: 入善町
status: collected
source_type: pdf
schedule_url: https://www.town.nyuzen.toyama.jp/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6667.html
calendar_urls:
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nyuzen--a.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nyuzenB.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026uehara.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026aoki.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026iino.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kosurido.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026araya.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kunugiyamaa.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026kunugiyamab.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026yokoyama.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026hunami.pdf
  - https://www.town.nyuzen.toyama.jp/material/files/group/4/2026nojyu.pdf
verify_sources:
  - legend-rules
  - pdf-render-pixels
  - visual-samples
license: proprietary-site
difficulty: 3
granularity: dated-calendar
district_unit: 地区 (入善地区A・上原地区など。大字との対応表は無い)
district_count_approx: 12
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 入善町 調査記録

令和8年度の日程は、町公式「令和8年度 ごみ、リサイクルカレンダー」(6667.html、更新日 2026-03-01) の地区別 PDF 12 本にある。
日付入りの月別カレンダー (2026年4月〜2027年3月) で、1 地区 1 ページ。日付は文字、収集の区分はマスの絵 (ベクタの図形)。

- **収録:** 2026-12-14 に収録 (9 コース・12 地区)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/nyuzen-town](../../../tools/pdf-extractor/nyuzen-town/)
- **資料:** [research/](research/README.md) (地区別 PDF 12 本・集合住宅の一覧・掲載ページ・分け方の資料。Mac で取得)

## 一次ソース

- 掲載ページ: 町公式「令和8年度 ごみ、リサイクルカレンダー」
- 地区別 PDF: 入善地区A / 入善地区B / 上原 / 青木 / 飯野 / 小摺戸 / 新屋 / 椚山A / 椚山B / 横山 / 舟見 / 野中
  (青木と飯野、小摺戸と椚山A、舟見と野中は中身が同じ PDF。カレンダーは 9 通り)
- 区分: 燃やせるごみ (週3回) / 燃やせないごみ（ビニール・プラスチック・ゴム類）(週1回、第2を除く) / 燃やせないごみ（金属・ガラス・粗大ごみ類）(第2○曜日) / リサイクルの日 (第n水曜日の●)

## 形式と読み方の罠

- この作業環境 (クラウド) からは町のサイトに直接つながらない (プロキシが接続を拒否する)。PDF は Mac で取得した
- 区分は文字ではなく絵 (袋の色と丸) で描かれている。図形の塗り色と大きさで読む。白い袋の縁は地区で黒とマゼンタがあり、塗りの無い縁はマゼンタの袋と取り違えやすい
- ビニール・プラスチック・ゴム類の見出しは「毎週○曜日」だが、第2○曜日 (金属・ガラス・粗大ごみ類の日) には絵が無い
- 祝日に当たった金属・ガラス・粗大ごみ類の日は翌週に移っているが、印も注記も無い (絵だけ)
- 5/6 (振替休日) の入善地区A・B だけ、祝日にリサイクルの日がある
- 地区は大字と一致しない (鉄道線と国道8号線で分かれる)。大字から地区を引く表は見つからない
- リサイクルの日に集める品目はカレンダーに無い。一覧表 (2024年4月) は「資源ステーションによって収集しているものが違います」と書く
- 一覧表の資源の行には新聞・雑誌の欄もあるが、「★資源ステーションでは収集していません。」とある (再生広場と地区・PTA等の資源回収だけ)。リサイクルの日には入れない

## 祝日・年末年始

- 祝日は収集しない (マスに絵が無い)。その代わりの特別収集 (「特」の印と月の下の注記) がある
- 年末年始は 12/31 まで収集 (上原・舟見・野中の 12/31 は「休」)、1/1・1/2 は収集しない

## 照合に使えるもの

- カレンダーと独立に日付を並べた資料は見つからなかった
- 見出しの文の規則 + 祝日・印・注記: 全日照合 (照合 A、不一致 0)
- 同じ PDF を poppler で画像にして画素の色で読み直したもの: 9 通りの全マスで照合 (照合 B、不一致 0)
- 目で読んだ見本 3 か月 (照合 C、不一致 0)

## ライセンス・オープンデータ

- 収集日のオープンデータ・CSV は見当たらない。ライセンス明示なし

## 経緯

- 2026-12-14 調査開始、同日収録 (ドラフト PR)
- 2026-12-15 技術検証の指摘で、リサイクルの日の紙類から新聞・雑誌を外し、スプレー缶・ライターの出し方を注記に足した (進行管理役の判断)
