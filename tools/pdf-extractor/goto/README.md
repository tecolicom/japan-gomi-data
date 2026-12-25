# 五島市 (goto) extractor

市公式「ごみカレンダー」の令和8年度 地区別 PDF 15 本 → course YAML 15 本。

```
node fetch.mjs                            # 案内ページと PDF 15 本を cache/ へ
EXTRACTED_AT=2026-12-15 node build.mjs    # course-*.yaml を書く (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                           # 照合 A (目視サンプル) / B (抽出との全日照合) / 改竄試験
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・PDF の一覧・品目名 → 語彙と塗り色の対応 (`LABELS`) |
| `extract.py` | PDF 1 本のマス (日) ごとに品目名と塗り色を読む。曜日と列・全日の網羅を検査する |
| `parse.mjs` | 案内ページの町内会一覧の読み取りと、品目名×塗り色の突き合わせ (`cellCats`) |
| `build.mjs` | 実日付 → `classifyRules` (foldMonthlyNth) → 食い違いを overrides に → 自己照合 → 出力 |
| `verify.mjs` | `PDF_SAMPLES` (目で読んだ 155 日) と抽出との照合、改竄試験 13 通り |

## 読み方

- 月表示 6 つの原点は曜日見出しの「日」(9pt)。列は同じ行の「月」〜「土」の x
- 日の数字 (24.5pt) の上端から -15〜+28pt、列の見出しの x-8〜x+37pt をマスとし、
  そこにある 7.5pt の品目名と、幅 10〜60pt の塗り矩形を集める
- 塗りは同じ位置の矩形が重なっていたら後に描いたもの (半泊地区の PDF で起きる)
- 品目名から決まる色の集合と、マスの塗りの色の集合が一致しないと throw

## 次の版で見るところ

- 案内ページの PDF のファイル名 (`R8` → `R9`)。`sources.mjs` の `PDF_FILES` と `EDITION_JA`・`PERIOD`
- 塗り色が変わったら `LABELS` の色。build が「色が合わない」で止まるので気づける
- `PDF_SAMPLES` は版ごとに目で読み直す
