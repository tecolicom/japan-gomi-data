# 自分の展開 (mine.json) と PR の全日展開 (yaml.json) を比べる。
# 区域は「区 + 一覧の住所」で対応を取る (PR は name=町名、note=区「一覧の住所」)。
# usage: python3 -I compare_sendai.py mine.json yaml.json [--tamper]
import sys, json, re, unicodedata, collections, datetime as dt
mine = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
if '--tamper' in sys.argv:
    c = sorted(pr)[10]; d0 = sorted(pr[c]['cal'])[40]; pr[c]['cal'][d0] = pr[c]['cal'][d0][:-1]
    c2 = sorted(pr)[20]; a = pr[c2]['areas'].pop(0); n = pr[c2]['notes'].pop(0)
    c3 = sorted(pr)[21]; pr[c3]['areas'].append(a); pr[c3]['notes'].append(n)
    print('tamper:', c, d0, '/ area', a, n, c2, '->', c3)
def N(s): return unicodedata.normalize('NFKC', s).replace(' ', '')
pa = {}; shape = collections.Counter(); bad = []
for c, v in pr.items():
    assert len(v['areas']) == len(v['notes']), c
    assert not v['unknown'], (c, v['unknown'])
    for name, note in zip(v['areas'], v['notes']):
        note1 = note.split('\n')[0] if isinstance(note, str) else note
        m = re.match(r'^(青葉区|宮城野区|若林区|太白区|泉区)(?:「(.+?)」)?(.*)$', note, re.S); assert m, (c, name, note)
        ward, addr, rest = m.group(1), m.group(2) or name, m.group(3)
        if rest: bad.append((c, name, note))
        shape['note に住所あり' if m.group(2) else 'name が住所そのまま'] += 1
        if m.group(2) and not N(m.group(2)).startswith(N(name)): print('name が住所の頭でない:', c, name, note)
        k = (ward, N(addr)); assert k not in pa, k; pa[k] = (c, name, note)
print('PR areas', len(pa), dict(shape))
for b in bad: print('note に追記あり:', b)
ma = {}
for k, v in mine.items():
    for ward, addr in v['areas']:
        kk = (ward, N(addr)); assert kk not in ma; ma[kk] = k
print('mine areas', len(ma))
for k in sorted(set(ma) - set(pa)): print('資料だけ:', k)
for k in sorted(set(pa) - set(ma)): print('PR だけ:', k, pa[k])
# 所属コース: 自分の組み合わせ 1 つ ↔ PR の course 1 つ
m2c = collections.defaultdict(set); c2m = collections.defaultdict(set)
for k in set(ma) & set(pa): m2c[ma[k]].add(pa[k][0]); c2m[pa[k][0]].add(ma[k])
split = {k: v for k, v in m2c.items() if len(v) != 1}; merge = {k: v for k, v in c2m.items() if len(v) != 1}
print('組み合わせ → course が 1 対 1 でない:', split, merge)
days = pairs = dm = 0; diffs = []
alld = []; x = dt.date(2026, 4, 1)
while x <= dt.date(2027, 3, 31): alld.append(x.isoformat()); x += dt.timedelta(1)
for k, cs in sorted(m2c.items()):
    for c in cs:
        out = [d0 for d0 in pr[c]['cal'] if d0 not in alld]; assert not out, (c, out)
        for d0 in alld:
            a = set(mine[k]['cal'].get(d0, [])); b = set(pr[c]['cal'].get(d0, []))
            days += 1; pairs += len(a | b)
            if a != b: dm += 1; diffs.append((k, c, d0, sorted(a - b), sorted(b - a)))
        # course の name が組み合わせと合うか
        h, p, cn, pp = k.split('/')
        want = f'家庭ごみ {h[0]}・{h[1]} / プラ {p} / 缶・びん {cn} / 紙類 {pp[0]}・{pp[1]}{pp[2]}'
        if pr[c]['name'] != want: print('course name:', c, pr[c]['name'], '≠', want)
print(f'course {len(c2m)} × {len(alld)} 日 = {days} 日、(日付, 種別) {pairs} 組、不一致 {dm} 日')
for x in diffs[:40]: print('不一致:', x)
