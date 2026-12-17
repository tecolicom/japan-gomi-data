# 自分の写し (mine/*.txt) から全日を展開し、PR の course YAML の展開と比べる。
# YAML 側の展開は rules(weekly) と overrides(cancelled) を独自に解釈 (schedule.mjs とは別実装)。
import sys, re, glob, datetime as dt, yaml
mine_dir, course_dir = sys.argv[1], sys.argv[2]
DOW = {'月':0,'火':1,'水':2,'木':3,'金':4,'土':5,'日':6}
YDOW = {'MO':0,'TU':1,'WE':2,'TH':3,'FR':4,'SA':5,'SU':6}
GROUP = {'shigen':['glass_bottle','beverage_can','metal','cloth','paper'],'pla':['plastic'],'pet':['pet_bottle','hazardous'],'burn':['burnable']}
def days(s): return {DOW[c] for c in re.findall(r'([月火水木金土日])曜日', s)}
def split(name):
    m = re.fullmatch(r'(.+?)(\d)～(\d)丁目', name)
    if m: return [f'{m[1]}{i}丁目' for i in range(int(m[2]), int(m[3])+1)]
    m = re.fullmatch(r'(.+?)(\d)・(\d)丁目', name)
    if m: return [f'{m[1]}{m[2]}丁目', f'{m[1]}{m[3]}丁目']
    return [name]
mine = {}
for f in sorted(glob.glob(mine_dir + '/*.txt')):
    if f.endswith('night.txt'): continue
    for line in open(f, encoding='utf-8'):
        if not line.strip(): continue
        t = line.split()
        name = re.sub(r"【注\d】", "", t[0]); sh, pl, pe, bu, office = t[-5:]
        for a in split(name):
            assert a not in mine, a
            mine[a] = {'shigen': days(sh), 'pla': days(pl), 'pet': days(pe), 'burn': days(bu)}
start, end = dt.date(2026,10,1), dt.date(2027,3,31)
OFF = {dt.date(2026,12,31), dt.date(2027,1,1), dt.date(2027,1,2), dt.date(2027,1,3)}
def mine_days(a):
    out = set(); d = start
    while d <= end:
        if d not in OFF:
            for g, ds in mine[a].items():
                if d.weekday() in ds:
                    for c in GROUP[g]: out.add((d, c))
        d += dt.timedelta(1)
    return out
pr = {}
for f in sorted(glob.glob(course_dir + '/course-*.yaml')):
    y = yaml.safe_load(open(f, encoding='utf-8'))
    cancel = {o['date'] for o in y.get('overrides') or [] if o.get('cancelled')}
    other = [o for o in y.get('overrides') or [] if not o.get('cancelled')]
    assert not other, (f, other)
    for r in y['rules']: assert r['pattern'] == 'weekly', (f, r)
    s = set(); d = start
    while d <= end:
        if d not in cancel:
            for r in y['rules']:
                if d.weekday() in {YDOW[x] for x in r['days']}: s.add((d, r['category']))
        d += dt.timedelta(1)
    for a in y['metadata']['areas']:
        assert a['name'] not in pr, a['name']
        pr[a['name']] = s
print('areas mine', len(mine), 'pr', len(pr))
print('only mine', sorted(set(mine) - set(pr)))
print('only pr', sorted(set(pr) - set(mine)))
tot = mis = 0; daysum = 0
for a in sorted(set(mine) & set(pr)):
    m = mine_days(a); p = pr[a]
    tot += len(m | p); daysum += len({d for d,_ in m | p})
    diff = m ^ p
    if diff:
        mis += len(diff); print('MISMATCH', a, sorted(diff)[:6])
print('area-category-days compared', tot, 'area-days', daysum, 'mismatches', mis)
