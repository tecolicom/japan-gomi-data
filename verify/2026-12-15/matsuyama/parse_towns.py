#!/usr/bin/env python3 -I
"""町別地区検索一覧 (chikukensaku-*.html 8 ページ) → 町名・カナ・地区・粗大区分の表。
使い方: python3 -I parse_towns.py <HTML のディレクトリ> towns.json
"""
import sys, os, json, re, html
from html.parser import HTMLParser

class T(HTMLParser):
    def __init__(self):
        super().__init__(); self.rows = []; self.row = None; self.cell = None; self.tables = 0
    def handle_starttag(self, tag, attrs):
        if tag == 'table': self.tables += 1
        if tag == 'tr': self.row = []
        if tag in ('td', 'th'): self.cell = ''
        if tag == 'br' and self.cell is not None: self.cell += ''
    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            self.row.append((tag, self.cell.strip())); self.cell = None
        if tag == 'tr' and self.row is not None:
            self.rows.append(self.row); self.row = None
    def handle_data(self, d):
        if self.cell is not None: self.cell += d

src, out = sys.argv[1], sys.argv[2]
rows = []
for k in ['a', 'ka', 'sa', 'ta', 'na', 'ha', 'ma', 'yarawa']:
    s = open(os.path.join(src, f'chikukensaku-{k}.html'), encoding='utf-8').read()
    t = T(); t.feed(s)
    assert t.tables == 1, (k, t.tables)
    head = t.rows[0]
    assert [c[1] for c in head] == ['住所', 'カナ', 'ごみカレンダー地区', '粗大ごみ申込区分'], head
    upd = re.search(r'更新日：([0-9年月日]+)', s).group(1)
    n = 0
    for r in t.rows[1:]:
        assert len(r) == 4 and all(c[0] == 'td' for c in r), (k, r)
        name, kana, chiku, sodai = [c[1] for c in r]
        assert name and kana and chiku, (k, r)
        rows.append(dict(page=k, name=name, kana=kana, chiku=chiku, sodai=sodai)); n += 1
    print(k, n, '更新日', upd, file=sys.stderr)
json.dump(rows, open(out, 'w'), ensure_ascii=False, indent=0)
print('rows', len(rows), '地区', len({r['chiku'] for r in rows}), file=sys.stderr)
