# 仙台市 収録の資料

仙台市のごみ収集日を作ったときに見た一次資料です。
次の版を作るときの見比べや、データの確かめ直しに使えるように残しています。

## ライセンスの注意

**ここにある市の資料は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は仙台市にあります。収集日の照合・記録のために、出典を明記して置いています。
転載するときは市の利用条件を確かめてください。

## 市の資料

取得日はすべて 2026-12-15 (UTC)。市のサイトのものをそのまま保存した (SHA-256 の先頭 16 桁を添える)。
出典の URL は、`https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/` を `…/` と略して書く。

| ファイル | 中身 | 出典 |
|---|---|---|
| `ichiran.html` | 「収集曜日一覧」の入口 (更新日 2026-09-25) (7785cff3cf829c3d) | `…/yobi/ichiran.html` |
| `ichiran-a.html` | 収集曜日一覧（青葉区）HTML (091b19fec80b2728) | `…/yobi/ichiran-a.html` |
| `ichiran-m.html` | 収集曜日一覧（宮城野区）HTML (08fc17589d29a6e5) | `…/yobi/ichiran-m.html` |
| `ichiran-w.html` | 収集曜日一覧（若林区）HTML (58392415ddee5958) | `…/yobi/ichiran-w.html` |
| `ichiran-t.html` | 収集曜日一覧（太白区）HTML (d36e2111da718f0d) | `…/yobi/ichiran-t.html` |
| `ichiran-i.html` | 収集曜日一覧（泉区）HTML (89666691a3342e50) | `…/yobi/ichiran-i.html` |
| `01_aoba.pdf` | 生活ごみ収集曜日一覧（青葉区）令和7年7月1日 (8e5c5ec7afbf9ae9) | `…/yobi/documents/01_aoba.pdf` |
| `02_miyagino.pdf` | 同（宮城野区）(785ef743f99d0ac0) | `…/yobi/documents/02_miyagino.pdf` |
| `03_wakabayashi.pdf` | 同（若林区）(75147a1c77f72896) | `…/yobi/documents/03_wakabayashi.pdf` |
| `04_taihaku.pdf` | 同（太白区）(576dbf431da9604e) | `…/yobi/documents/04_taihaku.pdf` |
| `05_izumi.pdf` | 同（泉区）(718a80c52f380a8b) | `…/yobi/documents/05_izumi.pdf` |
| `nenmatu.html` | 年末年始のごみ収集等のお知らせ (更新日 2026-11-30) (a5d45606ec729aef) | `…/oshirase/nenmatu.html` |
| `kategomi.html` | 家庭ごみの出し方 (更新日 2026-10-26)。「祝休日も収集します」(365d01a674031c1c) | `…/wakekata/kategomi.html` |
| `yoki.html` | プラスチック資源の出し方 (更新日 2026-09-15) (ad411e476fda8858) | `…/wakekata/yoki.html` |
| `dashikata.html` | 缶・びん・ペットボトル、廃乾電池類の出し方 (更新日 2025-01-14) (fed4ad27ba1028c0) | `…/wakekata/dashikata.html` |
| `kamirui.html` | 紙類の出し方 (更新日 2026-10-27) (60711d2a2c3bcc01) | https://www.city.sendai.jp/shigenkasuishin/kurashi/machi/genryo/gomi/wakekata/kamirui.html |

build と verify は `tools/html-extractor/sendai/cache/` に fetch した同じファイルを読む (ここのファイルは読まない)。
