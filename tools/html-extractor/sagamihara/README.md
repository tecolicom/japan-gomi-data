# 相模原市 HTML 抽出

市公式「地域別収集曜日」の区別 HTML 表 3 ページ (緑区・中央区・南区) から収集日程を作る。
政令市なので、横浜・川崎と同じく course slug は `<区romaji>-<n>`。

## 入力

この作業環境 (クラウド) からは `www.city.sagamihara.kanagawa.jp` へ直接つながらない (プロキシで 403)。
そのため、クラウドブラウザでページを開き、表の行をアクセシビリティツリーから
`municipalities/kanagawa/sagamihara/research/` に写して、それを入力にしている。fetch.mjs は無い。

| ファイル | ページ |
|---|---|
| `1008307-midori.txt` / `1008308-chuo.txt` / `1008309-minami.txt` | 区別の収集曜日表 (53 / 42 / 31 行) |
| `1008310-night.txt` | 燃やすしかないごみの夜間収集地区 (10 地区) |
| `1008306-common.txt` / `1026380-yearend-r8.txt` | 共通の注意・祝日 / 令和8年度の年末年始 (build は読まない) |
| `nittei_202610-p38-39.txt` / `pdf-yearend-and-chirashi.txt` | 冊子 p38-39 との照合記録 / PDF の読み取り記録 |

写しの形 (`町名 | 曜日 | 曜日 | 曜日 | 曜日・曜日 | 所管事業所`) から外れる行は parse.mjs が throw する。
市サイトにつながる環境では、HTML を取得して写しと突き合わせると、写しの誤りを機械で確かめられる (まだしていない)。

## 手順

1. `node fetch-yomi.mjs` — ABR 町字マスター神奈川県版から 3 区の町字を cache/ へ (配信元に届かなければ同梱版)
2. `node --test parse.test.mjs`
3. `EXTRACTED_AT=2026-12-17 node build.mjs` — `municipalities/kanagawa/sagamihara/2026-10--2027-03/` を作り直す
4. `node verify.mjs` (`TZ=Asia/Tokyo` でも)

## 区分とカテゴリ

- 燃やすしかないごみ（一般ごみ） (週2) → `burnable`
- 資源 (週1) → `glass_bottle` + `beverage_can` + `metal` + `cloth` + `paper` (同じ日)
- プラスチック (週1) → `plastic`
- ペットボトル・有害ごみ (週1) → `pet_bottle` + `hazardous` (同じ日)

## build がしている検査

- 夜間地区のすべての範囲が、どこかの区の【注】付きの行に当たること。【注】付きの行のすべてに夜間地区があること
- 夜間地区の資源・プラスチック・ペットボトル・有害ごみの曜日が、当たる行と同じこと (違えば throw)。
  燃やすしかないごみの曜日が違う 2 地区 (橋本・矢部) は area の note に書く
- 同じ区に同じ名前の area が 2 つ無いこと
