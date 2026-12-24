# 南砺市 収録の資料

南砺市のごみカレンダーを作るときに見る一次資料の置き場です。

## ライセンスの注意

**市の資料 (PDF・画像) は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は南砺市にあります。収集日の照合・記録のための引用として、出典を明記して置いています。

## 資料の一覧

作業環境 (クラウド) からは市のサイト (www.city.nanto.toyama.jp) に接続できないため、
下の PDF は手元の Mac から取得してこのディレクトリに置いた。ファイル名は配布元と同じ。
接続できる環境では `node tools/pdf-extractor/nanto/fetch.mjs --force` で取り直せる。

一覧ページ: 南砺市「令和8年度（2026年度）ごみ収集カレンダー」(市民協働課、更新日 2026-02-16)
https://www.city.nanto.toyama.jp/soshiki/shiminkyodo/2/5/6906.html

| ファイル | 中身 | 出典 | 取得日 |
|---|---|---|---|
| `jyouhana2026.pdf` | 城端地域 令和8年度 家庭ごみ収集カレンダー | https://www.city.nanto.toyama.jp/material/files/group/12/jyouhana2026.pdf | 2026-12-14 |
| `tairakamitaira2026.pdf` | 平・上平地域 | https://www.city.nanto.toyama.jp/material/files/group/12/tairakamitaira2026.pdf | 2026-12-14 |
| `toga2026.pdf` | 利賀地域 | https://www.city.nanto.toyama.jp/material/files/group/12/toga2026.pdf | 2026-12-14 |
| `inami2026.pdf` | 井波地域 | https://www.city.nanto.toyama.jp/material/files/group/12/inami2026.pdf | 2026-12-14 |
| `inokuti2026.pdf` | 井口地域 | https://www.city.nanto.toyama.jp/material/files/group/12/inokuti2026.pdf | 2026-12-14 |
| `fukuno2026.pdf` | 福野地域 | https://www.city.nanto.toyama.jp/material/files/group/12/fukuno2026.pdf | 2026-12-14 |
| `fukumitu2026.pdf` | 福光地域 | https://www.city.nanto.toyama.jp/material/files/group/12/fukumitu2026.pdf | 2026-12-14 |
| `fukunotikubetu.pdf` | 福野地域 地区別一覧表 (ごみカレンダー用地区名一覧) | https://www.city.nanto.toyama.jp/material/files/group/12/fukunotikubetu.pdf | 2026-12-14 |

## 取得の記録

2026-12-14 (JST) に Kaz さんの手元の Mac から curl で取得した。一覧ページの更新日は 2026-02-16 のままで、
リンク先は上の表と同じ 8 本だった。Last-Modified はサーバーの応答ヘッダー。

| ファイル | バイト数 | SHA-256 (先頭16桁) | Last-Modified |
|---|---:|---|---|
| `jyouhana2026.pdf` | 2,059,697 | `10cba8ca2d72607f` | 2026-02-13 09:18:52 GMT |
| `tairakamitaira2026.pdf` | 2,043,133 | `e6805e4541957df3` | 2026-02-13 09:20:14 GMT |
| `toga2026.pdf` | 2,071,714 | `6eb2b1a3e3cd7c7b` | 2026-02-13 09:21:14 GMT |
| `inami2026.pdf` | 2,056,398 | `162c4c1fa858295b` | 2026-02-13 09:21:39 GMT |
| `inokuti2026.pdf` | 3,131,157 | `3ced9a52c3de6732` | 2026-02-13 09:22:08 GMT |
| `fukuno2026.pdf` | 2,071,298 | `4db3134fe626277a` | 2026-02-13 09:22:35 GMT |
| `fukumitu2026.pdf` | 1,195,757 | `18280a8e5f9c9570` | 2026-02-13 09:23:03 GMT |
| `fukunotikubetu.pdf` | 59,376 | `a0516316bc59a11f` | 2025-03-13 06:47:40 GMT |

`fukunotikubetu.pdf` (福野地域 地区別一覧表) だけは Last-Modified が 2025-03-13 で、令和8年度版として作り直されたものかは未確認。

## 切り出した画像

福野地域の地区名一覧 `fukunotikubetu.pdf` の 1 ページ目を高さ 2600px で描画し、福野中部の部分だけを切り出したもの (2026-12-25)。文字は変えていない。七ツ屋に燃えるごみの曜日が 3 通りあることを示す。

| 画像 | 中身 | 切り出した範囲 (左, 上, 右, 下。px) | バイト数 | SHA-256 (先頭16桁) |
|---|---|---|---:|---|
| `fukunotikubetu-chubu.png` | 福野中部の行 | (150, 166, 1617, 1024) | 200751 | `605f595d4b529f0d` |
