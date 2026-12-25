# 高崎市 ごみ収集カレンダー抽出 (html-extractor/takasaki)

高崎市「町内会別ごみ収集表」(HTML) から `municipalities/gunma/takasaki/2026-04--2027-03/course-*.yaml` を生成し、
地域別の「年間収集カレンダー」(令和8年度、PDF) と照合する。`meta.yaml` と `taxonomy.yaml` は手書き (build は書かない)。

## 一次ソース

- 町内会別ごみ収集表: https://www.city.takasaki.gunma.jp/page/5492.html
  (全地域の町内会 → 燃やせるごみの曜日・燃やせないごみ (資源物) の第n曜日。2023-12-18 更新)
- ごみかわら版・年間収集カレンダーの一覧: https://www.city.takasaki.gunma.jp/page/2171.html
  - ごみかわら版 2026 (地域別 7 版): 品目の組 (どの品目を何の日に出すか) の根拠
  - 年間収集カレンダー 令和8年度 (地域別 6 版。新町地域は無い): 照合に使う
- 新町地域の収集日: https://www.city.takasaki.gunma.jp/page/1518.html (照合 S)
- 年末年始: https://www.city.takasaki.gunma.jp/page/5815.html (12/30〜1/3 は収集しない)
- 祝日: https://www.city.takasaki.gunma.jp/page/4287.html (祝日・振替休日も収集する)
- 町字: ABR 町字マスター (`_lib/abr.mjs`。配信元に届かなければ同梱版)

表は曜日の規則だけで日付を持たない。カレンダーは日付を持つが、高崎地域の版のほかは文字が図形 (アウトライン) で、
日の数字だけがテキスト層にある。

## パイプライン

```
node fetch.mjs                          # ページ 5 つ・PDF 13 本・ABR を cache/ に
EXTRACTED_AT=YYYY-MM-DD node build.mjs  # 表 → course YAML。expandRange の再展開と別実装の日付計算の一致を自己検証
node verify.mjs [--mutate]              # 年間収集カレンダー・新町地域のページと照合
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・地域ごとの品目の組 (`GROUPS`)・年末年始・表とカレンダーの食い違いの扱い |
| `parse.mjs` | 5492.html の表 → 行 (地域・町内会・曜日・第n曜日)。知らない列見出し・曜日の書き方は throw |
| `areas.mjs` | 町内会名のセル → area (「、」区切り・括弧の補足・丁目・「N区」) |
| `rules.mjs` | 曜日・第n曜日の日付計算 (`Date.UTC` だけを使う) |
| `build.mjs` | 行 → course。ABR の町字を付ける |
| `cal_grid.py` | 年間収集カレンダーの PDF → 日付のまとまり (`groups`) / 倉渕地域の日めくり型の塗り (`kurabuchi`)。pdfplumber |
| `calendar.mjs` | `cal_grid.py` の呼び出し (`findPython`)、まとまりの見出し・町内会名の読み |
| `verify.mjs` | 照合 A・A'・K・S・R と改竄試験 (`--mutate`) |

## 照合

詳細と結果は `municipalities/gunma/takasaki/meta.yaml`。

- **A** 年間収集カレンダー 5 本 (高崎・箕郷・群馬・榛名・吉井) の「燃やせないごみ・資源物収集日」のまとまり 39 個 × 24 日を、
  そのまとまりの町内会の course の展開と比べる
- **A'** カレンダーのまとまりの町内会と表の町内会の割り当て。高崎地域はテキストで、ほかの 4 地域は目視で写したもの (`MANUAL`)
- **K** 倉渕地域のカレンダー (日めくり型) の塗りの色で 365 日を読み、倉渕の course と比べる
- **S** 新町地域のページの表と 5492.html の新町地域の行
- **R** 高崎地域の表から他地域の別表へ送る行の町名が、送り先の表にあるか

照合していないもの: 燃やせないごみの日の品目の組 (`GROUPS`。生成と共有)、倉渕地域のほかの燃やせるごみの日付
(カレンダーには曜日の見出ししか無い)、年末年始の燃やせるごみの休み (5815.html とカレンダーの文だけが根拠で生成と同じ)。
