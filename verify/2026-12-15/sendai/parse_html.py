# 収集曜日一覧 (区別 HTML) を自分で読む。PR の生成器・course YAML は見ていない。
# usage: python3 -I parse_html.py <research dir> <out.json>
import sys, re, json, html
from html.parser import HTMLParser
WARDS = [('a', '青葉区'), ('m', '宮城野区'), ('w', '若林区'), ('t', '太白区'), ('i', '泉区')]
HEAD = ['カナ', '住所', '家庭', 'プラ', '缶・びん', '紙類']

class P(HTMLParser):
    # 入れ子の表 (凡例) があるので、表・行・マスを積んで読む
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.tables = []; s.stack = []; s.h2 = None; s.inh2 = False; s.h2txt = ''
    def top(s): return s.stack[-1] if s.stack else None
    def handle_starttag(s, tag, a):
        t = s.top()
        if tag == 'table': s.stack.append({'h2': s.h2, 'rows': [], 'row': None, 'cell': None, 'depth': len(s.stack)})
        elif tag == 'tr' and t is not None: t['row'] = []
        elif tag in ('td', 'th') and t is not None and t['row'] is not None:
            a = dict(a)
            assert 'colspan' not in a and 'rowspan' not in a or t['depth'] or True
            t['span'] = t.get('span', False) or 'colspan' in a or 'rowspan' in a
            t['cell'] = [tag, '']
        elif tag == 'h2': s.inh2 = True; s.h2txt = ''
        elif tag == 'br' and t is not None and t['cell'] is not None: t['cell'][1] += '\n'
    def handle_endtag(s, tag):
        t = s.top()
        if tag == 'table': s.tables.append(s.stack.pop())
        elif tag == 'tr' and t is not None and t['row'] is not None: t['rows'].append(t['row']); t['row'] = None
        elif tag in ('td', 'th') and t is not None and t['cell'] is not None: t['row'].append(tuple(t['cell'])); t['cell'] = None
        elif tag == 'h2': s.inh2 = False; s.h2 = s.h2txt.strip()
    def handle_data(s, d):
        for t in s.stack:
            if t['cell'] is not None: t['cell'][1] += d
        if s.inh2: s.h2txt += d

def clean(x): return x.replace('\xa0', ' ').strip()

out = []; oddities = []; skipped = []
for k, ward in WARDS:
    src = open(f'{sys.argv[1]}/ichiran-{k}.html', encoding='utf-8').read()
    p = P(); p.feed(src)
    n = 0
    for t in p.tables:
        rows = [[(tg, clean(v)) for tg, v in r] for r in t['rows']]
        if not rows or [v for _, v in rows[0]] != HEAD:
            # 行見出しの表でないもの (五十音の目次) は中身を確かめて飛ばす
            txt = ''.join(v for r in rows for _, v in r)
            # 目次 (カナだけ) か凡例 (「紙類の収集日について」の説明) であること。住所の行が紛れていないこと
            assert re.fullmatch(r'[ァ-ヶ\s]*', txt) or '紙類の収集日について' in txt, (ward, txt[:80])
            assert not any(len(r) >= 6 for r in rows) or re.fullmatch(r'[ァ-ヶ\s]*', txt), (ward, txt[:80])
            skipped.append((ward, txt[:30].replace('\n', ' ')))
            continue
        assert not t.get('span') and t['depth'] == 0, ward
        assert re.fullmatch(r'[ア-ワ]行?(、[ア-ワ]行?)*', t['h2'] or ''), t['h2']
        for r in rows[1:]:
            vals = [v for _, v in r]
            assert all(tg == 'td' for tg, _ in r)
            if len(vals) != 6:
                extra = vals[6:]
                assert len(vals) > 6 and all(e == '' for e in extra), (ward, vals)
                oddities.append(f'{ward} {vals[1]}: マスが {len(vals)} 個 (余りは空)')
                vals = vals[:6]
            assert all(vals), (ward, vals)
            out.append({'ward': ward, 'gyo': t['h2'], 'kana': vals[0], 'addr': vals[1],
                        'home': vals[2], 'pla': vals[3], 'can': vals[4], 'paper': vals[5]})
            n += 1
    # 表の外に <tr> が残っていないこと
    assert len(re.findall(r'<tr[\s>]', src)) == sum(len(t['rows']) for t in p.tables), ward
    print(ward, n, file=sys.stderr)
print(len(out), 'rows', file=sys.stderr)
for o in skipped: print('skipped table:', o, file=sys.stderr)
for o in oddities: print('oddity:', o, file=sys.stderr)
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
