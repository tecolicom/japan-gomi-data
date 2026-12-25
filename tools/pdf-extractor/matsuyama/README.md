# 松山市 (matsuyama)

「地区別ごみカレンダー」令和8年度 (2026-04〜2027-03) の地区別 PDF 43 本から 43 コースを作る。

```
node fetch.mjs                          # cache/ に PDF 43 本・英語版一覧表・町別地区検索一覧 8 ページ・ABR を取る
EXTRACTED_AT=2026-12-15 node build.mjs  # course-*.yaml を書く (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                         # 照合 A (アイコンの色) / B (英語版一覧表)
node verify.mjs --mutate                # 改竄 13 通りがすべて検出されることを確かめる
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL、コース (PDF ↔ 地区 ↔ 英語版の No)、品目ラベル → 語彙、休止の日の説明、ABR の読み替え |
| `parse.mjs` | 一覧ページのリンクと町別地区検索一覧の表を読む。想定外の形は throw |
| `extract.py` | PDF 1 本 → 表題・凡例・日付ごとの品目ラベル・アイコンの色 (JSON) |
| `build.mjs` | ラベル → 語彙 → `classifyRules` → overrides → 自己検証 → course YAML |
| `verify.mjs` | 照合 A (アイコンの色)・B (英語版の転記 `ENGLISH` を独自に展開)・改竄試験 |

## PDF の読み方 (extract.py)

- 月の枠は 4×3。マス 32×37.5pt の位置から暦の日を決め、マスの数字 (GothicMB101Pro-Bold 20pt) が暦と合うことを全日確かめる
- 数字は白の縁取りと色の塗りの 2 回描かれる。白の字は捨てる
- 6 週目は 5 段目のマスを斜線で割り、10pt の日付と 5pt のラベルを置く
- ラベル (GothicMB101Pro-DeBold、野忽那の一部だけ UDShinGoPr6N-DeBold) は 1 文字ずつ最寄りのマスへ割り当て、マスごとにつなぐ。1 マスに 2 行あれば throw
- アイコンは数字の中心を含む 9〜34pt の塗りの曲線・矩形。文字の色 (INK) は除く
- 日付の欠け・余りは throw

## build.mjs

- 一覧ページのリンクが `COURSES` と 1 対 1 で合わなければ throw
- 本土は `MAINLAND_LABELS`、中島地域は凡例「第n曜ごみ」の品目を `ISLAND_ITEMS` で語彙にする。未知のラベルは throw
- 「休止」は `CANCEL_NOTES` に説明が無ければ throw。規則で収集になる日だけ `cancelled`
- 規則と実日付の差は品目ごとの override。weekly の品目が欠ける日は throw
- `expandRange` の再展開が読み取りの全日と一致しなければ書き出さない
- area: 町別地区検索一覧 → ABR (`mt_town_fullset_pref38.csv`、小字 type 3 を含む)。分割町は地区名で分け、境が無いことを note に書く

## 照合が確かめないもの

- 照合 A は同じマスの文字とアイコンを比べるので、マス ↔ 日付の対応の誤りと、中島地域の凡例 → 語彙の割り当ての誤りは見つからない
- 照合 B (英語版) は 1 年古い版で、隔週の紙類と金物・ガラス類の位相、休止の日、中島地域の「第n曜ごみ」の中身を持たない
- 町名 → 地区を確かめる別の資料は無い
