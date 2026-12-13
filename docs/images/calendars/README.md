# 収録した自治体のカレンダー画像

収録が終わった自治体の 1 コース・1 か月を、月表示のカレンダーにした画像です。
Qiita のアドベントカレンダー
[「AIエージェントと作る、私の街のゴミカレンダー」](https://qiita.com/advent-calendar/2026/gomi-cal)
の各記事の冒頭に載せています。

| 画像 | 自治体 / コース / 月 | 記事 |
|---|---|---|
| `koshigaya-1-2026-12.png` | 越谷市 第1地区 2026年12月 | 1 日目 |
| `fujimino-a-2026-12.png` | ふじみ野市 A地域 2026年12月 | 2 日目 |
| `tokyo-ota-1-2026-12.png` | 大田区 コース 1 2026年12月 | 3 日目 |
| `fujimino-a-2026-04.png` | ふじみ野市 A地域 2026年4月 | 4 日目 (表示名を直したあと) |
| `toyama-1-2026-12.png` | 富山市 桜谷・五福 2026年12月 | 5 日目 |
| `sakata-5-2026-12.png` | 酒田市 地区番号5 2026年12月 | 6 日目 |
| `sakata-5-2027-01.png` | 酒田市 緑ケ丘1〜2丁目・宮野浦1〜3丁目・若宮町1〜2丁目 2027年1月 | 7 日目 (コース名を直したあと) |
| `nakatsugawa-1-2026-12.png` | 中津川市 10区・11区・12区・新町区・一色区 2026年12月 | 8 日目 |
| `katashina-vill-1-2026-12.png` | 片品村 1区 2026年12月 | 9 日目 |

## 作り方

公開中の `ics/<handle>/<course>.json` (表示名と色を含む) から HTML を作り、
headless Chrome で画像にして、下の余白を切り詰めています。

```bash
node render.mjs toyama 1 2026-12 toyama-1-2026-12.html
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,1500 \
  --screenshot=$PWD/toyama-1-2026-12.png file://$PWD/toyama-1-2026-12.html
python3 crop.py toyama-1-2026-12.png   # Pillow が要る
```

画像は 2026-12-07 時点のデータから作ったもので、データを直しても自動では更新されません。
