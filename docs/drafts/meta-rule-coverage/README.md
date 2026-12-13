# メタルール語彙の被覆率の判定

[`../2026-12-13-meta-rule-format-revision.md`](../2026-12-13-meta-rule-format-revision.md) §1・§4 の数字を出したスクリプト。
草案の検討用で、build や test には入っていない。

```
npm ci   # yaml を使う
node docs/drafts/meta-rule-coverage/coverage.mjs . [<別ブランチの worktree> ...] --json /tmp/cov.json > /tmp/cov.txt
node docs/drafts/meta-rule-coverage/summarize.mjs /tmp/cov.json
node docs/drafts/meta-rule-coverage/closure.mjs . [<別ブランチの worktree> ...]
```

- 引数の root を複数渡すと、同じ自治体は後の root が優先される。2026-12-13 の数字は
  main (4264961) と、`nakatsugawa` (PR #14)・`add-katashina-vill` (PR #15) の worktree を渡して出した。
- 判定の単位は (コース, 品目, 曜日)。各単位の実日付を、語彙ごとに生成した日付集合と比べて対称差を数える。
  差 0 = 規則だけ、1〜3 = 規則 + 例外、4 以上 = 列挙残。
- 語彙ごとの当てはめは「その値を持つ日の過半数が実収集なら採る」という多数決で、自由度が大きい語彙
  (月の集合・期間分割) は日付の少ない単位で過剰適合する。結果は上限として読むこと。
- 休業日は、そのコースの全日休止と、同じ自治体の全コースの全日休止の和集合の 2 通りで試す。
