# 宇和島市 (uwajima)

「令和8年度 ごみ出しカレンダー」(2026-04〜2027-03) の町名ごとの PDF 118 本から 32 コースを作る。
PDF は 4 地区 (宇和島・吉田・三間・津島) の「家庭ごみの収集日一覧」のページの表からリンクされている。

```
node fetch.mjs                          # cache/ に 4 ページと PDF 118 本 (52MB)、ABR を取る
EXTRACTED_AT=2026-12-15 node build.mjs  # course-*.yaml を書く (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                         # 照合 A (HTML の収集日一覧) / B (目視の PDF_SAMPLES)
node verify.mjs --mutate                # 改竄 13 通りがすべて検出されることを確かめる
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL、地区、アイコンの色 → 語彙、HTML の列 → 語彙、一覧とカレンダーの食い違い (`CONFLICTS` は unknown_periods に、`KNOWN_HTML_DIFF` は照合の説明に) |
| `parse.mjs` | 地区ページの表1 (rowspan/colspan を展開) → 行 (町名・PDF・列)。想定外の形は throw |
| `extract.py` | PDF 1 本 → `{days: {日付: [アイコン]}, kyu: [日付], images: [...]}` |
| `build.mjs` | 行 → PDF の読み取り → 実日付 → `classifyRules` → overrides → 自己検証 → 同じ日程の行をまとめて course YAML |
| `verify.mjs` | 照合 A (一覧)・B (目視)・改竄試験 |

## 読み方 (extract.py)

- 文字はアウトラインでテキスト層が無い。月の帯 (紺の矩形、幅 245〜255pt・高さ 18〜22pt) 12 本を見つけ、(上, 左) の順に 4〜3 月とする
- 帯の下の 7×5 のマスの罫線の位置を確かめ (±1.2pt)、日付はマスの位置と暦から決める。6 週目は斜線で分けたマスの左上 = 第5週・右下 = 第6週
- アイコンは塗りの CMYK が `ICONS` の色から ±0.03 以内の 5pt 以上の図形。「休」は黒い 9〜15pt の正方形の曲線 (× の印)
- マスの中の画像 (差し替え後の 8 本の 9/30) は 144dpi で描き、彩度・明度の高い画素の色相の中央値をアイコンの色相と比べる。25° 以内で次に近い色と 15° 以上離れていなければ throw
- 日付の無いマスのアイコン、同じ日の同じアイコン 2 つは throw

## build.mjs が確かめること

- 「休」の日にアイコンが無い
- 毎週の品目が欠ける日は、ほかの品目も無い (cancelled で表せる) か throw
- `expandRange` の再展開が全 365 日の読み取りと一致する (`CONFLICTS` の日は除く)
- 1 コースが地区をまたがない

## 照合が確かめないもの

- 町名 → PDF の対応は、照合 A も build と同じ表の行を使う (一覧の町名の行が別の町の PDF を指していても見つからない)
- 年始の「休」は一覧に無く、目視 5 か月 (B) だけで確かめている
- 品目 → 語彙の割り当て (sources.mjs) は A・B とも build と共有している
