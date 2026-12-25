# 名護市 (nago) extractor

一次ソースは画像だけの「名護市ごみの分け方・衛生情報ハンドブック」。目視の転記 (`sources.mjs`) を入力にする。

```
node fetch.mjs                          # cache/ に PDF・案内ページ・年末年始のお知らせ・祝日 CSV
EXTRACTED_AT=2026-12-15 node build.mjs  # course-*.yaml (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                         # 照合 A〜D と改竄 15 通り
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・PDF の SHA-256・年末年始の文言・一覧の転記 (AREA_TABLE)・地区ページの転記 (DISTRICT_PAGES) |
| `parse.mjs` | 曜日の書き方 → 規則。地区ごとに一覧の全行が同じ曜日か、地区ページと一致するか |
| `build.mjs` | 地区 = コース。1/1 は休止、祝日と慰霊の日は unknown_periods。expandRange で全日を自己照合 |
| `verify.mjs` | 2 回目の読み・地区ページの見出しと曜日表・年末年始と生成 YAML の照合、改竄試験 |

PDF が差し替わると build は止まる。そのときは 34〜35・38〜42 ページを読み直して `sources.mjs` を直す。
