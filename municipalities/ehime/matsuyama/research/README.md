# 松山市 収録の資料

松山市のごみカレンダーを作ったときに見た一次資料のうち、代表的なものの写しです。
次の版 (令和9年度) を作るときの見比べや、読み方の確認に使えるように残しています。

## ライセンスの注意

**ここにある市の資料は、このリポジトリの CC BY 4.0 の対象ではありません。** 著作権は松山市にあります。
収集日の照合・記録のための引用として、出典を明記して置いています。転載するときは市の利用条件を確かめてください。

## 置いてあるもの

取得日はすべて 2026-12-15 (UTC)。

| ファイル | 中身 | 出典 |
|---|---|---|
| `r8gomicaletikubetu.html` | 一次ソースの一覧ページ「地区別ごみカレンダー（令和8年度（2026年度））」。地区別 PDF 43 本へのリンク | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.html |
| `2026bancho.pdf` | 番町地区のカレンダー (本土の代表。コース 1) | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.files/2026bancho.pdf |
| `2026futagami.pdf` | 二神地区のカレンダー (中島地域の代表。コース 43。凡例「第n曜ごみ」) | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.files/2026futagami.pdf |
| `garbagecalender.html` | 外国語版「ごみ収集曜日一覧表」のページ | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/garbagecalender.html |
| `english.pdf` | 同 英語版 (令和7年 2025-05-30 版)。照合 B に使った | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/garbagecalender.files/2025English2.pdf |
| `chikukensaku-*.html` | 町別地区検索一覧 (あ・か・さ・た・な・は・ま・や行) 8 ページ。町名 → 地区の表 | https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/chikukensaku-a.html ほか (入口 https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/chikukensaku.html) |

PDF は 1 本 1.6〜2.0 MB、43 本で約 73 MB あるので、全部は置いていない。
ほかの 41 本は一覧ページのリンクから取れる (`node tools/pdf-extractor/matsuyama/fetch.mjs`)。

## 地区別 PDF の SHA-256 (2026-12-15 取得)

収録に使った 43 本。市が差し替えたかどうかはこれと比べて確かめる。

```
a21d701f231e29a188252991325df6251b2f39f2342125aaba65ff1f5faeb496  2026aratama.pdf
3b1f5f1aa38938e8d0b700e05b339aef0f2cc180c3d557d9fdc7592a3edb281c  2026asanami_namba_masaoka.pdf
4ede25a22b85346f503cc36642f7ab032e940235f40b1b1899ef29c2cbd76285  2026awai_kono.pdf
66de4ad70ab152739100dfc07818f1de4512a58c613f329eff532d4d1d130191  2026bancho.pdf
f807fe6b4947fb92844a1dddd586375b89ffe6031dfd98adae269471a79c087d  2026dogo_yuzuki.pdf
5866e4663dcae75c8015e73a6eaae593d4fa974f1fec4974d862d62df7b76602  2026futagami.pdf
f9e071ec089ac24586028041cb0f08f61bf0cfbcab1bdf6e3d332a91540c336e  2026habu.pdf
4f81d2b290132302357f6b760213b8424dbb4820d777a23b5277183ae2e7645f  2026hisaeda.pdf
0f540b6a15645996ec297c089fd41ac21918f5c8c816328fcf0cbc9065550e11  2026hiura_gomyo.pdf
c34943084fa66aa6acbcdcff270c4d78bc749640b46871d4690e84a9b64c9719  2026hojo_tateiwa.pdf
3935d66a2718f75d46ab4690428c9ee63b6533b2fbacf9b93fb816d62796706c  2026horie.pdf
aa2dadc71cd9a59932e22dd297ca49cd7582c9476334c23746ab0a9cd71a1874  2026idai.pdf
f11d05a8f486eaaec1ab032b1e79a590af85613d4c83a150a43c078603c288ce  2026ishiihigashi.pdf
dbb08dfadb1573a6f5ea0218b652c7cd6cf91ff08f79daab5c5b5827939bb9d0  2026ishiinishi.pdf
99a019e567a5c606b99c800ad1ed05bd0acebb48ac87d9055e80d99a9a3a2a2e  2026kaminuwa_motonuwa.pdf
6be4f491944d3dfadf084b1729ec5a03abbfd60bb4467742914e0c894129c0db  2026kume.pdf
99412c0adb97aba1c29ff35bf0fda6f0f967faf32b09e62cdd04fc2e3f2e69b3  2026kutani.pdf
4b48b65c0ed1b8c30c04bee3a40241246524b56a98c63de9fc584ee18d037dd3  2026kuwabara.pdf
f1745a485a52bf52058fa5671f3ac098a2e0aff8b57e7a4544059ac7a10bae06  2026mibu.pdf
afb4fd4789db5db1333a0a6e526e415d3b4784da9f20737c82cd908367874a4c  2026misake.pdf
c74cc1d6f98d4ed53507907c38603dbb162c9d42a75cdb6df7e8439a4d699891  2026miyamae.pdf
f26524e204283789bf1bd53d46acf8cfb2dc73389c437f7e3cf998d536bb38dc  2026muzuki.pdf
22023be7aa41f5fed89e39fa8d4626103600c64055e4016f53d9003d11933d7b  2026nagashi_miyano_kounoura.pdf
2f53572251a9af5404fe8eb01927c53224cf46eb4a1bd032ed4623e54eb0f3ba  2026nakajimaoura.pdf
c3c8c44645389a2b0ba6155d80f17db152328e9118510bf18f4d608ee9ddaf57  2026nogutsuna.pdf
19f6c1f927d28908f38493f915ca797cdac9a2b6b4de4b440c6fa69cf54253a6  2026obama.pdf
1f2433422144354694c88fe22890e6bac327ef4422704f9588c1c60fe4c14d41  2026ono.pdf
a1a5d76f3e1bd18ccd5cdc0cf8e521ee55b2114b947adc0d14f8b5da8915ed38  2026shimizu.pdf
32bff6ead304ade904cf912b9367960d6ebc2d722e5b8950fe3ab32e4542a62b  2026shinonome.pdf
1b5f6bf1cec36d1bbdb1931b1033babf7f4e6ea7342f8d490b23465ba28b5143  2026shiomi.pdf
249b5387b67e62befec29d66bcdb1b02a8416cb543c1330b7ec27b2a8c74491a  2026shoseki.pdf
609d714f0c4628e186164134317c9dd11b2f27cd84df63f032028ac8c266215e  2026soga.pdf
f23120b0451b3a2eb76a003d1c0f861548a2d26b61006a7c990958c9f5ac2bf9  2026takahama_mitsuhama.pdf
113aa84bd974d7830fff9119b0708f39a882a74848fb5c297af4606a7d2d4e6f  2026tsuwaji.pdf
c0c5c3cd76ede056ad0845e196d0214fc2f468c3bd03eef1fe9bff7581221026  2026ukena.pdf
8ff56b523dd53c299cb408fa1ed897437c5f36f9c6ed5fcb116ac8c2b28eee18  2026uwama_kumata.pdf
50e2cd0f69e041775ca83bf6576d40a20db40ec2e5f1e83d6463f9200b5d8069  2026wake.pdf
933119c3ebdb52064862c4e8a44aa83446c1ed5e9ce7c02a2fa15af7216e9273  2026yasaka.pdf
6a19231fa2889159a9a053348ce0715555249b29aee12065a537776e33c18d92  2026yodo.pdf
978715bb148da27748c8816e995abfdd9d0ba27617602294322478f49d3a32a4  2026yoshiki_nyo_hatari_nakajimaawai.pdf
da39fce8e4adbccdcf5560d695e65a843a46bb9192427e7193a4b9bfbe2e6674  2026yugun.pdf
ed22493beda5114fbdc59c2703d9a9747c9aa34588d6e504a0a24ad4108acecf  2026yura_tomari.pdf
5d43e0a685c788e4384e4da14f1a78ead34e7ded5f4e27e9490b87d44e2c9eaa  2026yuyama.pdf
```

英語版 `english.pdf` (2025English2.pdf) は `3ac2140dceda2c884ef89ad234d9bf19976d7007dea55712e6e92eb99e6d4a39`。verify.mjs がこの値を固定していて、違えば止まる。
