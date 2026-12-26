# 射水市 収録の資料

射水市のごみカレンダーを作るときに見る一次資料の置き場です。

## ライセンス

射水市オープンデータカタログの「射水市ごみ収集カレンダー」は **CC BY 4.0** (カタログの表示)。
出典: 射水市「射水市ごみ収集カレンダー」射水市オープンデータカタログ
https://opendata.city.imizu.toyama.jp/dataset/household_waste_collection_calendar
(README の schedule_url の `dataset/2842674d-…` はこの URL へ転送される)

## 市の資料

令和8年度の地区別 PDF 14 本。取得日はすべて 2026-12-14 (JST)。作業環境 (クラウド) から市のサイトに接続できないため、
Kaz さんの手元の Mac から curl で取得した。リソース名とファイル名は CKAN API (`package_show`) で確かめた
(データセットの metadata_modified は 2026-04-01)。Last-Modified はサーバーの応答ヘッダー (GMT)。

ファイル名は配布元と同じにした。ただし次の 3 本は配布元の名前が使えないので付け替えた。
- 放生津地区② の配布名は `.pdf` だけ → `…_hojyozu2_r8.pdf`
- 大島地区①・② は配布名が同じ `…_oshima_r8.pdf` → `…_oshima1_r8.pdf`・`…_oshima2_r8.pdf`

表の `…` は `162116_household_waste_collection_calendar`。

| ファイル | 中身 (カタログのリソース名の地区) | 出典 (resource ID) | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---|---|---:|---|---|
| `…_shinminato_r8.pdf` | 新湊地区 | [89409f56](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/89409f56-1e81-4054-93c2-2f787df8a6e5/download/162116_household_waste_collection_calendar_shinminato_r8.pdf) | 1,477,060 | `e5e38f5d65ceca5d` | 2026-03-02 06:24:55 |
| `…_hojyozu_r8.pdf` | 放生津地区① | [c456ddd5](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c456ddd5-bcb5-492a-8fa7-cb043b5e4192/download/162116_household_waste_collection_calendar_hojyozu_r8.pdf) | 1,469,066 | `0e353d5efb7666d4` | 2026-03-02 06:34:10 |
| `…_hojyozu2_r8.pdf` | 放生津地区② | [99cd3ec8](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/99cd3ec8-7351-4e4f-b49b-8eb1ae12911a/download/.pdf) | 2,079,369 | `495f1439c7a64cb6` | 2026-04-01 00:28:12 |
| `…_tsukurimichi_kataguchi_horioka_shichimi_r8.pdf` | 作道・片口・堀岡・七美地区 | [17f40af0](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/17f40af0-3d20-4024-b0a3-0f4017f492a5/download/162116_household_waste_collection_calendar_tsukurimichi_kataguchi_horioka_shichimi_r8.pdf) | 1,514,202 | `dbcfb0987a99fe4f` | 2026-03-02 06:30:23 |
| `…_nakahushiki_ebie_hongo_tsukahara_r8.pdf` | 中伏木・海老江・本江・塚原地区 | [770a8a6b](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/770a8a6b-eac5-4fe8-83aa-bd7a6316ba7e/download/162116_household_waste_collection_calendar_nakahushiki_ebie_hongo_tsukahara_r8.pdf) | 1,512,491 | `53fc3608cc5a016a` | 2026-03-02 06:31:24 |
| `…_sanga_hashigejyo_kanayama_r8.pdf` | 三ケ・橋下条・金山地区 | [c028656e](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c028656e-a841-4feb-b9e2-6c255c358d73/download/162116_household_waste_collection_calendar_sanga_hashigejyo_kanayama_r8.pdf) | 1,469,687 | `68ec869f46933f9f` | 2026-03-02 06:32:02 |
| `…_hibari_r8.pdf` | 戸破地区 | [4a3af4ef](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/4a3af4ef-c201-4260-8e4b-0f65064f27cb/download/162116_household_waste_collection_calendar_hibari_r8.pdf) | 1,466,579 | `22170870bc4d0f60` | 2026-03-02 06:32:41 |
| `…_kurokawa_ikeda_ogo_r8.pdf` | 黒河・池多・大江地区 | [c667aaac](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c667aaac-31ae-485e-b93d-c2dd27e041aa/download/162116_household_waste_collection_calendar_kurokawa_ikeda_ogo_r8.pdf) | 1,461,085 | `5462a25ab3800f80` | 2026-03-02 06:33:39 |
| `…_taikoyama_nakataikoyama_minamitaikoyama_r8.pdf` | 太閤山・中太閤山・南太閤山地区 | [20302e04](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/20302e04-8a44-490d-93dd-5c7946cabaae/download/162116_household_waste_collection_calendar_taikoyama_nakataikoyama_minamitaikoyama_r8.pdf) | 1,458,292 | `636191629506ec80` | 2026-03-02 06:35:48 |
| `…_daimon_north_r8.pdf` | 大門地区（北部） | [5bc18986](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/5bc18986-f900-44b5-a03f-40dc78ac6baa/download/162116_household_waste_collection_calendar_daimon_north_r8.pdf) | 1,462,555 | `5cc2c39a1460dabb` | 2026-03-02 06:36:56 |
| `…_daimon_south_r8.pdf` | 大門地区（南部） | [01168a2c](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/01168a2c-9d1b-461c-9f79-a76a9ac47cff/download/162116_household_waste_collection_calendar_daimon_south_r8.pdf) | 1,473,923 | `20579c8ed57cd041` | 2026-03-02 06:37:30 |
| `…_oshima1_r8.pdf` | 大島地区① | [97e71876](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/97e71876-ba65-4937-b96f-150208c47b62/download/162116_household_waste_collection_calendar_oshima_r8.pdf) | 1,633,984 | `90c81e0c4740f1e6` | 2026-03-02 06:38:14 |
| `…_oshima2_r8.pdf` | 大島地区② | [7a29fb93](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/7a29fb93-4032-41a8-90e2-5a277174e80f/download/162116_household_waste_collection_calendar_oshima_r8.pdf) | 1,636,373 | `874e69f585c91f80` | 2026-03-02 06:38:51 |
| `…_shimo_r8.pdf` | 下地区 | [0c6c041d](https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/0c6c041d-146c-4258-9188-63e5eb2e909b/download/162116_household_waste_collection_calendar_shimo_r8.pdf) | 1,486,624 | `e5cfca834dfe2c0c` | 2026-03-02 06:39:25 |

放生津地区② だけは 2026-04-01 に差し替えられている (ほかは 2026-03-02)。この 1 本だけ PDF の圧縮形式も違い、字がすべて図形 (アウトライン) になっている (画像ではない。2026-12-15 に pdfplumber で確かめた)。
市公式サイト側の同じ PDF (www.city.imizu.toyama.jp/appupload/EDIT/141/…) は取得していない。

## 記事に載せるために切り出した画像

記事の説明に要る部分だけを、上の PDF から切り出したもの (引用)。著作権は射水市にある。

| ファイル | 中身 | 元の PDF |
|---|---|---|
| `hojyozu-nenmatsu.png` | 放生津地区① の、燃えるごみを火・金に集める地区の枠 (年末年始の案内) | `…_hojyozu_r8.pdf` |
| `hojyozu-names.png` | 放生津地区① の、燃えるごみの欄と右の表の左半分。町名と自治会名の対応を示す色の枠 (緑: 二の丸町と二の丸自治会、赤: 放生津町と中町・山王町の自治会) は記事のために足した | `…_hojyozu_r8.pdf` |
