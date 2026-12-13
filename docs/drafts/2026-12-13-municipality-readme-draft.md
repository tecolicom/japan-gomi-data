# 町ごとのファイルの管理方針 (草案: survey.yaml を README.md に寄せる)

- 状態: **未採用の草案** (2026-12-13)。採用されるまで現行の方針は `docs/glossary.md` と `AGENTS.md` のまま
- 前提: リポジトリ管理者 (Kaz) が 2026-12-13 に、`survey.yaml` を「今の項目を front matter に置き、
  notes を Markdown 本文にした `README.md`」にする案を選んだ。
  いきなり全部を切り替えるのは負担なので、**しばらくは両方の形式を読めるようにする**
- 試作: [`municipality-readme/`](municipality-readme/) (読み込み関数・全町の変換テスト・2 町の変換例)

## 1. いまの状態 (2026-12-13 の main、918f569)

| | 町の数 |
|---|---|
| `survey.yaml` がある | 133 |
| `meta.yaml` がある (= 公開している) | 47 |
| 両方ある | 43 |
| `survey.yaml` だけ (調査済み・未収録) | 90 |
| `meta.yaml` だけ (sabae, kamifurano-town, kawasaki, yokohama) | 4 |

`survey.yaml` の中身:

- 項目は 21 種類。全町にあるのは code・handle・name_ja・source_type・schedule_url・calendar_urls・
  verify_sources・license・difficulty・granularity・yearend・notes の 12 個
- **notes は全町で 1 本の長い文字列** (中央値 645 字、最長 2,523 字)。人が読む文章がファイルの大半を占める
- 28 町は notes に「【収録済 YYYY-MM-DD】…」以降の経緯を書き足している。
  これは SKILL.md Phase 5 の 3「survey.yaml に【収録済】を追記する」による。中身の多くは meta.yaml の notes と重なる
- `status: collected` は 28 町だけ。meta.yaml のある 43 町のうち 15 町には無く、収録の有無の印として当てにならない
- **スキーマが無い。** validate は YAML として読めることと handle の一致しか見ていない

`survey.yaml` を読むスクリプト (`tools/` は 4 か所ともコメントで触れているだけ):

| スクリプト | 読むもの | 用途 |
|---|---|---|
| `scripts/triage-csv.mjs` | 全項目 (notes を含む) | `docs/triage/<県>.yaml`・`triage.csv` (公開している調査台帳) |
| `scripts/triage-score.mjs` | 項目 (notes は読まない) | `docs/triage/scores.csv` |
| `scripts/check-new-editions.mjs` | `schedule_url` | 新しい年度版の見張りの監視先 |
| `scripts/validate.mjs` | handle | 構文と handle の検査 |
| `scripts/new-municipality.mjs` | `code` を正規表現で | 雛形の作成、`--pref` の取り違えの検出 |
| `scripts/build-ics.mjs` | (読まない) | meta.yaml が無い町を飛ばすだけ |

気づいたこと:

- **`docs/triage/` は 4 町ぶん古い。** survey.yaml は 133 町あるが triage.csv は 129 行、scores.csv は 127 行。
  中津川市・片品村・富山市・酒田市が入っていない (再生成は手動で、CI は見ていない)。README.md の「129 自治体」も同じ時点の数
- **`schedule_url` が 2 つのファイルで別のものを指す。** survey.yaml では案内ページ、meta.yaml の `source.schedule_url` では
  PDF・CSV への直リンク (survey.yaml の `calendar_urls` に当たる)。
  両方ある 43 町のうち、survey の `schedule_url` と meta の `source.index_url` が違う町が 13 ある
  (kurashiki, nagatoro-town, tsurugashima, hatoyama-town, ogose-town, tokorozawa, asaka, tokyo-ota, chuo, musashino,
  nishitokyo, nerima, sakata)。どちらが新しいかは町ごとに見ないと分からない

## 2. 方針の要点

1. **`README.md` は町の入口と調査記録。** front matter は台帳の項目、本文は人が読む調査記録。調査した町には必ず置く
2. **`meta.yaml` は配信の正典。** あることが「公開する」の印 (今と同じ)。配信データの出典 URL、運用ルール、検証記録を持つ
3. **同じことを 2 か所に書かない。** 収録したあとの経緯は meta.yaml に書き、README.md には 1〜3 行の要約とリンクだけを置く
4. **読み込みは 1 つの関数にまとめる。** スクリプトは形式を気にせず、同じ形のデータを受け取る
5. **移行は触った町から。** 新しく調べる町は最初から README.md、既存の町は収録・更新・訂正のときに変換する。一括変換は急がない

## 3. 役割分担

`municipalities/<県>/<handle>/` の中身。太字が今回変わるところ。

| ファイル | 何の正典か | 読み手 | 公開 |
|---|---|---|---|
| **`README.md`** | **調査記録と町の入口。** 一次ソースの所在・形式・難しさ・罠・照合の当て、調査の経緯、街のこと | 人、台帳と見張りのスクリプト | 台帳 (`docs/triage/`) として公開 |
| `meta.yaml` | 配信の正典。名前・コード・配信データの出典 URL (`source`)・保守者向けの運用と検証の記録 (`notes`)・利用者向けの備考 (`notices`、#16) | build-ics・生成器・照合 | notices だけ .ics に出る。notes は出さない |
| `taxonomy.yaml` | その町の語彙 | build-ics・ページ | 表示名として出る |
| `facts.yaml` | 利用者向けの読み物断片 (出典必須) | city.tecoli など | 出る |
| `bunbetsu-jiten.yaml` | 品目辞典 | 下流 | 出る |
| `<収録期間>/course-*.yaml` | 日程本体 | build-ics | 出る |
| `research/` (#17) | 添付資料 (画像・検証スクリプト・検証の報告)。`research/README.md` はその目録 (ファイルごとの出典とライセンス) | 人 | リポジトリに置くだけ |

### 重なりの解消

| 重なっているもの | 正典 | もう片方の扱い |
|---|---|---|
| 町の名前・コード・handle | レジストリ (`tools/_lib/registry.mjs`) | 両方に置いてよい。validate がレジストリと突き合わせる |
| 案内ページの URL | 収録済みなら meta.yaml `source.index_url`、未収録なら README.md | README.md の値は調査時点の記録として残す。見張りは meta を先に見る (§5)。13 町の食い違いは移行のときに見る |
| 一次ソースの直リンク | 収録済みなら meta.yaml `source.schedule_url` と course の `metadata.source` | README.md の `calendar_urls` は調査時点の記録 |
| 収録したあとの経緯 (照合・祝日・年末年始・判断) | meta.yaml `notes` | **README.md には書かない。** 「収録」の要約 1〜3 行と meta.yaml へのリンクだけ |
| 利用者に見せる不明点・注意 | meta.yaml `notices` / course の notices (#16) | README.md には調べた結果としての事実を書いてよいが、公開カレンダーには出ない |
| 収録したかどうか | meta.yaml があるかどうか | **`status` 項目は書かない。** 読み込み関数が meta.yaml の有無から作る (今の 28 町の `status: collected` は読み捨てる) |
| 仕組みの手がかり (CMS・PDF の作られ方・似た町) | README.md の本文 | `research/README.md` は資料の目録にとどめる (決めてほしいこと 3) |

## 4. README.md の形

### front matter

今の survey.yaml の項目をそのまま置く。**値も名前も変えない** (台帳の列と互換にするため)。
`notes` だけは front matter に置かず、本文にする。

| 項目 | 必須 | 型 | 意味 |
|---|---|---|---|
| `code` | ○ | 文字列 (5 桁の団体コード、引用符付き) | |
| `handle` | ○ | 文字列 | ディレクトリ名と一致 |
| `name_ja` | ○ | 文字列 | |
| `population` | | 整数 | |
| `source_type` | ○ | `csv` `json` `html` `pdf` `txt` `api` `none` `unknown` | |
| `schedule_url` | ○ | URL | 収集日程の**案内ページ** (直リンクではない。名前の変更は決めてほしいこと 2) |
| `calendar_urls` | ○ | URL の配列 | 日程の PDF・CSV への直リンク |
| `verify_sources` | ○ | 文字列の配列 | 照合に使えそうな資料 |
| `license` | ○ | `cc-by` `pdl` `proprietary-site` `unknown` など | |
| `difficulty` | ○ | 0〜5 | |
| `granularity` | ○ | `dates` `weekday-rules` `partial` `none` `unknown` | |
| `district_unit` | | 文字列 | |
| `district_count_approx` | | 整数 | |
| `yearend` | ○ | `calendar-explicit` `announced` `unknown` | |
| `core_missing` | | 真偽 | |
| `score_overrides` | | mapping | 台帳スコアの手動補正 |
| `recommendation` | | 文字列 | 今 1 町だけ。残すか本文へ移すかは移行のときに決める |
| `collected_at` | | 日付 | 今 1 町だけ。meta.yaml があれば不要 |
| `surveyed_at` | ○ | 日付 (引用符付き) | 最後に調べた日 |

列挙の値は今のデータから拾ったもの。本実装では `schema/survey.schema.json` を作り、
**README.md の front matter と survey.yaml の両方を同じスキーマで検査する** (今は検査が無い)。

### 本文の構成

見出しは「あれば書く」。空の見出しは置かない。上から順に:

```markdown
# <町名> 調査記録

<結論を 1〜3 行: 収録できるか、何が難しいか>

- **収録:** YYYY-MM-DD に収録済み (N コース)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/<形式>-extractor/<handle>](...)
- **資料の画像:** [research/](research/README.md)

## 一次ソース
## 形式と読み方の罠
## 地区の単位
## 祝日・年末年始
## 照合に使えるもの
## ライセンス・オープンデータ
## 仕組みの手がかり        (#17 の手がかり。CMS・PDF の作られ方・似た町)
## 街のこと
## 経緯                    (日付つき。調査・撤退・訂正。収録後のことは meta.yaml へ)
```

- 書き方は今の SKILL.md の notes の規則 (1 文ずつ改行、括弧の中では改行しない) を引き継ぐ。一覧は 1 件 1 行
- GitHub でフォルダを開くとこの README.md がそのまま表示される。
  front matter は GitHub では表として表示される
- 未収録の町では「収録」の行を書かない。撤退した町は経緯に理由を書く

例: [片品村 (収録済み)](municipality-readme/examples/katashina-vill/README.md)・
[新島村 (未収録)](municipality-readme/examples/niijima-vill/README.md)。
片品村は今の survey.yaml の notes にある収録後の部分を、要約 1 行と meta.yaml へのリンクに縮めた。

## 5. 両方の形式を読む仕組み

### 読み込み関数 (本実装では `tools/_lib/survey.mjs`)

試作は [`municipality-readme/survey-record.mjs`](municipality-readme/survey-record.mjs)。

```js
loadSurveyRecord(dir) → { format: 'readme' | 'yaml', path, data, notes } | null
```

- `README.md` に front matter があれば新形式、無ければ `survey.yaml` を読む
- **両方あればエラー** (どちらが正典か分からなくなるため)。変換は 1 コミットで「README.md を足して survey.yaml を消す」
- front matter の無い `README.md` は調査記録として扱わない (普通の説明文書を置いてもよい)
- front matter に `notes` を書いたらエラー (本文に書く)
- `data` は front matter の項目、`notes` は本文 (旧形式なら notes の文字列)。
  本実装では `data.status` を meta.yaml の有無から作る

`new-municipality.mjs` の `code` の正規表現読みも、この関数に置き換える。

### 各スクリプト

| スクリプト | 変更 |
|---|---|
| `triage-csv.mjs` | 読み込みを関数に置き換える。`notes` 列には本文を入れる (台帳の互換のため)。県別 YAML のキーの順は notes が最後になる (1 回だけ差分が出る) |
| `triage-score.mjs` | 読み込みを関数に置き換えるだけ |
| `check-new-editions.mjs` | 監視先の順を「meta `source.index_url` → README/survey の `schedule_url` → course の出典」にする。今は survey が先。**13 町で監視先が変わる**ので、切り替える前に 13 町の URL を確かめる |
| `validate.mjs` | 両方の形式をスキーマで検査。両方あればエラー。handle・code をレジストリと突き合わせる。何形式の町が何町あるかを最後に出す (移行の進み具合が見える) |
| `new-municipality.mjs` | 雛形を README.md で作る (front matter + 見出しだけの本文)。既存の survey.yaml があれば今と同じく触らない |
| `build-ics.mjs` | 変更なし (meta.yaml の有無で決めている) |

台帳を CI で再生成して差分を見ると、§1 の「4 町ぶん古い」が起きなくなる。これは別の話なので、やるかどうかは決めてほしいこと 5。

### 変換の道具 (本実装では `scripts/survey-to-readme.mjs <handle>`)

- 機械変換: front matter は項目と値をそのまま、本文は notes を 1 文ずつ改行して「調査メモ」の見出しの下に置く
- 見出しを付けて整理するのは人 (またはエージェント) の仕事。機械変換だけで終えた町は「調査メモ」の見出しで分かる
- 試作 [`roundtrip.mjs`](municipality-readme/roundtrip.mjs) で全 133 町を機械変換して読み直し、
  front matter の項目が 1 つも変わらないこと、notes が空白の違いを除いて同じことを確かめた (不一致 0)。
  変換後の front matter の値を 1 つ変える・`code` を数値にすると、比較が不一致を出すことも確かめた

## 6. 移行の順番

| 段階 | 中身 | データの変更 |
|---|---|---|
| 0 | この草案を決める (§9) | なし |
| 1 | 読み込み関数・スキーマ・validate・各スクリプトの切り替え・変換の道具。**台帳の再生成結果が今と同じ** (キーの順を除く) ことを確かめる | なし |
| 2 | 文書の書き換え (§8)。`new-municipality` が README.md を作るようにする | なし |
| 3 | **新しく調べる町は README.md で始める。** 既存の町は、収録・次年度版の更新・調査の訂正で触るときに変換する (その町の PR の中で) | 触った町だけ |
| 4 | meta.yaml だけの 4 町に README.md を置くか決める (決めてほしいこと 4) | 4 町 |
| 5 | 残りが少なくなったら機械変換で一括。そのあと survey.yaml の読み込みをやめる | 残り全部 |

- 段階 3 で変換するときに、「【収録済】」以降の経緯を meta.yaml と見比べ、重なりを消す。meta.yaml に無いことだけ README.md に残す
- 段階 5 の時期は決めない。両方を読める状態は、読み込み関数が 1 つなので長く続けても負担が小さい

## 7. 作業中の PR との関係

- **#16 (共通の仕組み・公開カレンダーの備考):** 矛盾しない。#16 で meta.yaml は `notes` (保守者向け、公開しない) と
  `notices` (利用者向け、.ics に出る) に分かれる。この草案の README.md 本文は、そのどちらでもない「調査の記録」。
  調べて分からなかったことは、利用者に見せるなら notices、保守のためなら notes、調査の過程なら README.md。
  #16 が直す `docs/glossary.md`・`docs/playbook.md`・`README.md` を段階 2 でも直すので、#16 のマージを待ってから書き換える
- **#17 (町ごとの調査記録 `research/`):** README.md が町の入口になり、`research/` はその下の添付資料の置き場になる。
  #17 は「仕組みの手がかり」を `research/README.md` に書くとしているが、この草案では手がかりの文章は町の README.md の本文へ、
  `research/README.md` はファイルの目録 (出典・取得日・ライセンス) へ寄せる案にした (決めてほしいこと 3)。
  片品村は main に `research/README.md` が既にある (目録と画像の見どころ)。その形はこの草案でもそのまま使える
- **#19 (メタルール草案の改訂):** ファイルが重ならない。#19 が `docs/drafts/README.md` と `docs/glossary.md` を直すので、
  この PR は `docs/drafts/README.md` に触れていない (草案の一覧への追加は #19 のマージ後に回す)

## 8. 直す文書とスクリプトの範囲 (段階 2)

| ファイル | 直すところ |
|---|---|
| `AGENTS.md` | 「データの単位」の survey.yaml の行。不変条件の「survey.yaml だけ残して終わる」 |
| `docs/glossary.md` | ファイルの表の survey.yaml の行 (README.md に)。「収録したかどうか = meta.yaml の有無」を明記 |
| `README.md` | 「データ」の survey.yaml の行、`docs/triage/` の「正典は survey.yaml」、自治体数 |
| `CONTRIBUTING.md` | 「survey.yaml だけ残して」・「ライセンスは meta.yaml と survey.yaml に記録」 |
| `docs/playbook.md` | §1 冒頭の「まず survey.yaml を見る」、§4 の手順への言及 (#17 の 7 と合わせる)、§6 の指示文の「survey.yaml の参照」 |
| `.claude/skills/add-municipality/SKILL.md` | Phase 1 の 5 (survey を読む)、撤退の手順、**Phase 5 の 3「【収録済】を追記する」を「README.md の収録の行と meta.yaml へのリンク」に変える** |
| `.github/DISCUSSION_TEMPLATE/show-and-tell.yml` | 選択肢「調査だけ (survey.yaml)」 |
| `index.html` | 台帳の説明の「東京・埼玉 125 自治体」 (今も古い) |
| `scripts/*.mjs` | §5 の表 |
| `tools/*/README.md` などの survey.yaml への言及 | 直さない (書いた時点の記録) |

## 9. 決めてほしいこと

1. **この方針で進めるか** (README.md = 調査記録と入口、meta.yaml = 配信の正典、収録後の経緯は meta.yaml だけ)
2. **`schedule_url` の名前。** README.md の front matter では案内ページなのに、meta.yaml では直リンクを指す。
   新形式では `index_url` に改め、読み込み関数で旧名も読む案がある。台帳の列名は互換のため当面 `schedule_url` のまま。
   私の案は「変えない」(負担を増やさない)。混乱が実際に起きているなら変える
3. **仕組みの手がかりをどちらに書くか。** 町の README.md の本文 (この草案) か、#17 のとおり `research/README.md` か
4. **meta.yaml だけの 4 町** (sabae, kamifurano-town, kawasaki, yokohama) に README.md を置くか。置くと台帳に福井・北海道・神奈川の県ファイルが増える
   (check-new-editions.mjs のコメントが survey.yaml を作らなかった理由に挙げている)。私の案は「触ったときに置く」
5. **台帳 (`docs/triage/`) を CI で再生成するか。** 今は手動で、4 町ぶん古い

## 10. 分からないこと

- 13 町の案内ページ URL の食い違いが、どちらが新しいのか (町ごとに見ていない)
- GitHub の front matter の表示が、長い URL の配列でどこまで読めるか (スマホで見ていない)
- 台帳 (`docs/triage/`) を外部で使っている人がいるか。いるなら notes 列の中身が Markdown になることを告知する必要がある
