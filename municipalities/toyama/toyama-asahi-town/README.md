---
code: "16343"
handle: toyama-asahi-town
name_ja: 朝日町
status: collected
source_type: pdf-text
schedule_url: https://www.town.asahi.toyama.jp/soshiki/jumin_kodomo/kankyo/gomikankei/3200.html
calendar_urls:
  - https://www.town.asahi.toyama.jp/material/files/group/6/sakaimiyazakiR8karenda.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/dairaR8karenda.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/sasagawaR8karenda.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/4tomari1ku2kuR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/5tomari2kunozokuR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/6tomari2kuhontyousaiwaityouR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/7tomari3kuR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/8gokasyousakuramatiasahigaokaR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/9gokasyoutukiyamakusanoakagawaR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/10nanbomatinanbohokaR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/11nanbonozokuR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/12tonomatiR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/13yamazakinozokuR8gomikarenda-.pdf
  - https://www.town.asahi.toyama.jp/material/files/group/6/14ooienosyouR8gomikarenda-.pdf
verify_sources:
  - カレンダーのマスの塗り色 (品目名の文字と別の道)
  - 町のページ「家庭ごみの出し方」(3201.html、品目の区分)
  - 町のページ「プラスチック資源一括回収」(3231.html、資源物は回収かごのある町内会だけ)
license: proprietary-site
difficulty: 2
granularity: dates
district_unit: 地区 (カレンダーの 14 地区。どの大字・町内会がどの地区かはカレンダーに無い)
district_count_approx: 15
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 朝日町 調査記録

収集日の一次ソースは、町の「令和８年度 家庭ごみ・資源物 収集カレンダー」地区別 PDF 14 本。
1 枚の上に 4 つの枠 (燃やせるごみ・ビニ・プラ・金属・粗大・資源物の収集日の文)、下に 12 か月の暦があり、マスに品目名が入っている。

- **収録:** 2026-12-14 に収録済み (14 本・15 コース)。マスの品目名と塗り色の 2 つの道で全日照合して不一致 0

## 一次ソース

- 「ごみカレンダー」(soshiki/jumin_kodomo/kankyo/gomikankei/3200.html、2026-02-28 更新) の地区別 PDF 14 本
  - 境・宮崎、大平、笹川、泊一区・泊二区（中町）、泊二区（中町・本町・幸町を除く）、泊二区（本町・幸町）、泊三区、
    五箇庄（桜町・旭ヶ丘）、五箇庄（月山・草野・赤川）、南保（町南保・池谷町・明野・陽光台）、南保（町南保・池谷町・明野・陽光台を除く）、
    山崎（殿町）、山崎（殿町を除く）、大家庄
- 同じページに令和7年度版も残っている (取得していない)

## research/ に置いた資料 (2026-12-14 取得、出典と SHA-256 は research/README.md)

- カレンダー: 地区別 PDF 14 本 (令和８年度)
- 町のページ (家庭ごみの出し方・プラスチック資源一括回収・空きビン・空き缶) はブラウザーで読んだ。要点は research/README.md

## 形式と読み方の罠

- 文字入りの PDF。マスに品目名 (燃やせるごみ・ビニ・プラ・金属・粗大・資源物) があり、品目ごとに塗り色が違う。品目が 2 つのマスは対角線で塗り分け
- **品目名の字の大きさがそろっていない。** 殿町 5 月の 2 マスだけ 5.79pt (ほかは 6pt 台)。大きさで品目名を選ぶと落ちる
- 塗りを後から描き替えたマスがある (泊三区 5/1 は燃やせるごみの桃の上にビニ・プラの青)。描いた順に重ねて見る
- 同じ字・同じ塗りを 2 度重ねて刷ったマスがある (五箇庄（月山・草野・赤川）の 1 月など)
- 枠の収集日の文と暦が違う日が多い (祝日の振り替え・冬の資源物・年末年始)。暦が正
- 冬の資源物の注記「１回目の金曜日のみ」の地区でも、1 月は元日 (1 回目の金曜) が休みで 3 回目の 1/15 に資源物がある
- 6 週ある月は最後の行が「24/31」のように 2 日で 1 マス
- **作業環境から町のサイトに直接つながらない** (2026-12-14)。原本はリポジトリ管理者の Mac から取得して research/ に置いた

## 地区の単位

- カレンダーの 14 地区。五箇庄（桜町・旭ヶ丘）は資源物の枠が「資源物（旭ヶ丘）」なので、桜町と旭ヶ丘を別のコースにした (15 コース)
  - 桜町は資源物なしにして、area に「桜町で資源物の収集があるかは分からない」と注記した。理由は推測で、町のページに「回収かごが設置されていない場合は出せない」とあることから、桜町には回収かごが無いのではないかと考えた (桜町に回収かごが無いとはカレンダーにも町のページにも書かれていない)。この分け方は進行管理役の判断 (2026-12-14)。桜町で出せるかは確かめていない
- 地区と大字・町内会の対応を示す町の資料は見つけていない

## 祝日・年末年始

- 燃やせるごみは祝日もほとんど収集する。ビニ・プラ・金属・粗大・資源物は祝日に収集せず、ビニ・プラは近くの日に移り (マスの注記)、金属・粗大は 3 回目に移る (枠の注記)
- 12/31〜1/2 はほぼ休み。カレンダーにそのまま出ている

## 照合に使えるもの

- マスの塗り色 (文字と別に読める)
- 枠の収集日の文と注記 (規則)
- 日付を並べた別の資料は無い

## ライセンス・オープンデータ

- 収集日のオープンデータは見当たらない。ライセンス明示なし

## 街のこと

- 燃やせるごみの収集が、地区によって週2日か週3日に分かれる。23 地区のうち 17 地区が週3日、6 地区が週2日。理由は、見た資料には書かれていない
- 資源物回収広場は泊・殿町・舟川新の 3 か所。ペットボトル・アルミ缶・段ボールなどは広場や拠点・集団回収に出す
- 令和8年4月から、プラスチック製品もプラスチック製容器包装と一緒に「プラスチック資源」として出す。リチウムイオン電池の分別収集も始まった
