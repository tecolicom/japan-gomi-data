# 自分の読み取り (labels.json, 町内会一覧) と PR の展開結果を町内会ごとに比べる
import json, sys, unicodedata, re
D = sys.argv[1]
lab = json.load(open(f'{D}/labels.json')); pr = json.load(open(f'{D}/pr.json'))
raw = json.load(open(f'{D}/areas_raw.json'))
MAP = {'kanen': 'B', 'funen': 'N', 'shigen1': 'R1', 'shigen2': 'R2'}
def split(s):
    s = s.split('。')[0]; out = []
    for x in s.split('、'):
        m = re.match(r'(.+?)(\d区(?:・\d区)+)$', x)
        if m: out += [m.group(1) + y for y in m.group(2).split('・')]
        else: out.append(x)
    return out
def nm(s): return unicodedata.normalize('NFKC', re.sub(r'\(.*?\)', '', s)).replace('ヶ', 'ケ').replace('デイ', 'ディ')
def grp(cats):
    g = set()
    for c in cats:
        if c == 'burnable': g.add('B')
        elif c == 'non_burnable': g.add('N')
        elif c in ('newspaper', 'magazine', 'cloth', 'zatsugami', 'paper_misc', 'chirashi'): g.add('R2')
        else: g.add('R1')
    return g
# PR の区分名を確認
cats = set(c for v in pr.values() for cs in v['cal'].values() for c in cs)
print('PR categories', sorted(cats))
mine = {}
for k, s in raw.items():
    for a in split(s): mine[nm(a)] = k
prarea = {}
for k, v in pr.items():
    for a in v['areas']: prarea[nm(a['name'] if isinstance(a, dict) else a)] = k
print('mine', len(mine), 'pr', len(prarea))
print('only mine', sorted(set(mine) - set(prarea))); print('only pr', sorted(set(prarea) - set(mine)))
print('course differs', [(a, mine[a], prarea[a]) for a in mine if a in prarea and mine[a] != prarea[a]])
R1 = {'beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper'}
tot = ok = 0; bad = []; incomplete = []
for k, v in pr.items():
    for d, l in lab[k].items():
        m = {MAP[x] for x in l}
        cs = set(v['cal'].get(d, []))
        g = set()
        if 'burnable' in cs: g.add('B')
        if 'non_burnable' in cs: g.add('N')
        if 'paper_cloth' in cs: g.add('R2')
        if cs & R1:
            g.add('R1')
            if cs & R1 != R1: incomplete.append((k, d, sorted(cs)))
        tot += 1
        if g == m: ok += 1
        else: bad.append((k, d, sorted(m), sorted(g)))
    extra = set(v['cal']) - set(lab[k])
    if extra: print('PR dates outside period', k, sorted(extra)[:5])
print('days', tot, 'match', ok); print('mismatch', bad); print('R1 split', incomplete)
