# 市のページ p005710.html の「地域 → カレンダー」の表を読み、(地域のマスの文字, パターン) の一覧にする。
# 使い方: python3 -I areas.py <p005710.html> <out.json>
import sys, re, html, json
s = open(sys.argv[1], encoding='utf-8').read()
rows = []
for t in re.findall(r'<table.*?</table>', s, re.S):
    t = re.sub(r'<br\s*/?>', '\n', t)
    for r in re.findall(r'<tr.*?</tr>', t, re.S):
        cells = [html.unescape(re.sub(r'<[^>]+>', '', c)) for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', r, re.S)]
        if len(cells) != 2 or cells[0].strip() == '地域': continue
        name = [x.strip() for x in cells[0].split('\n') if x.strip()]
        pats = sorted(set(re.findall(r'p005710_d/fil/([0-9A-B-]+)_[tb]\.pdf', r)))
        lab = sorted(set(re.findall(r'([0-9](?:-[AB])?)-?[表裏]', cells[1])))
        assert len(pats) == 1 and pats == lab, (name, pats, lab)   # リンク先とリンクの文字が同じパターン
        rows.append({'cell': name, 'pattern': pats[0]})
json.dump(rows, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(rows), Counter(r['pattern'] for r in rows))
