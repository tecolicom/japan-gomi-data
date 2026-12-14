# 富山県 収録の独立検証 (技術検証セッション)

各町のドラフト PR とは別に、一次資料 (各町ブランチの research/) を PR の転記を見ずに読み、
収集日を全日展開して PR の course YAML (正典 schedule.mjs で展開) と突き合わせる。
このブランチは検証用。PR・各町ブランチには書かない。

## 使い方

```
python3 -I verify/toyama/<町>/<町>_expand.py mine.json        # 自分の書き起こし → 全日展開
node verify/toyama/expand_courses.mjs <repo> <course dir> pr.json   # PR の YAML → 全日展開 (要 npm ci)
python3 -I verify/toyama/compare.py mine.json pr.json        # 区域単位で比較
```

## 氷見市 (PR #22, add/himi 63fce76) — 2026-12-14

- 資料: research/R8gomisyuusyuukeikaku.pdf (SHA-256 92678e29931ccbc0…)。150dpi の画像から 29 行を書き起こし (himi_rows.py)、
  テキスト層と機械照合して 29 行×6 セル・158 町内名すべて一致
- 結果: 158 区域すべて同じコース、収集日 3,700 日・(日付, 品目) 5,483 組で不一致 0
  (北加納・北八代は括弧書きを note に分けた表記の違いのみ)
- 展開の解釈 (自分で決めたもの): 第n曜日 = 月の n 回目の曜日 / 1/1〜1/3 全休 / 祝日は通常 /
  神代だけ 1/10 に資源 (缶・びん・紙) とプラ / 年２回 = 印刷の日付
- 第n の読み方の外部証拠: 年２回の日付 58 個はすべて、その行の燃やせないごみ・プラの日に当たる
  (「月の n 回目」で 58/58、「第n週」で読むと 22 個が外れる)
- 冊子 (65294864.pdf, 平成30年3月) 14 ページ: 年２回 = リサイクルする小型家電製品類ほか。「収集日は市広報や地区の回覧板等で確認」
