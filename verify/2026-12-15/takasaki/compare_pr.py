"""PR 側の全日展開 (yaml.json) と、自分の書き起こし (mine.json = 表、kurabuchi.json = 倉渕のカレンダー) を比べる。

使い方: python3 -I compare_pr.py <yaml.json> <mine.json> <kurabuchi.json> [--mutate]

- 区域: PR の area を表の行の項目 (cross.py の items と同じ割り方) に 1 対 1 で対応させ、過不足を出す。
- 暦: area ごとに、PR の course の 365 日 (日付, 種別キー) と、表の行から展開した 365 日を比べる。
  course 単位でも、所属する全 area の行の展開が互いに同じであることを確かめる。
- 倉渕: カレンダーの塗り (可燃 2 組・不燃・資源物) と PR の 6 course を 365 日で比べる。
- --mutate: PR 側を 1 日書き換えて不一致が出ることを確かめる。
"""
import sys, json, re, unicodedata, datetime, importlib.util, os, io, contextlib
here = os.path.dirname(os.path.abspath(__file__))

def load_items():
    # cross.py の norm / items だけを使う (本体は実行しない)
    src = open(os.path.join(here, 'cross.py'), encoding='utf-8').read()
    ns = {}
    exec(src[:src.index('mine = json.load')], ns)
    return ns['norm'], ns['items']
norm, items = load_items()

pr = json.load(open(sys.argv[1])); mine = json.load(open(sys.argv[2])); ku = json.load(open(sys.argv[3]))
if '--mutate' in sys.argv:
    c = pr['tu-fr-th24']['cal']; c['2026-07-09'] = [x for x in c['2026-07-09'] if x != 'non_burnable']
    c = pr['kurabuchi-tu-fr-we3']['cal']; c.pop('2026-12-20')
    pr['yoshii-tu-fr-mo13-res-we24']['areas'].remove('吉井地域 小根'); pr['yoshii-tu-fr-th13-res-we24']['areas'].append('吉井地域 小根')

DAYS = [(datetime.date(2026, 4, 1) + datetime.timedelta(days=i)).isoformat() for i in range(365)]
assert DAYS[-1] == '2027-03-31'

A = {}
for r in mine['rows']:
    for it in items(r['cell']):
        A[(r['region'], it)] = r
def strip_note(s):
    return re.sub(r'\((?:[^()]*(?:を含む|を除く)|全区)\)$', '', s)
A2 = {}
for (reg, it), r in A.items():
    k = (reg, strip_note(it)); assert k not in A2, k
    A2[k] = (it, r)

bad = 0; seen = set(); n_area = 0; extra = []
for cid, c in pr.items():
    for d in c['cal']:
        assert d in DAYS, (cid, d)
    rows = []
    for a in c['areas']:
        n_area += 1
        m = re.match(r'(倉渕|新町|群馬|箕郷|吉井)地域 (.*)', a)
        reg, name = (m.group(1), m.group(2)) if m else (None, a)
        name = norm(name)
        cands = [(rg, name) for rg in ([reg] if reg else ['高崎', '榛名']) if (rg, name) in A2]
        if len(cands) != 1:
            extra.append((cid, a)); continue
        it, r = A2[cands[0]]
        assert cands[0] not in seen, a
        seen.add(cands[0]); rows.append((a, r))
    for a, r in rows:
        diff = [(d, r['cal'].get(d, []), c['cal'].get(d, [])) for d in DAYS if sorted(r['cal'].get(d, [])) != sorted(c['cal'].get(d, []))]
        if diff and cid == 'tu-fr-nb-unknown':
            # 栄町 (西側): PR は燃やせないごみの日を unknown にしている。燃やせるごみだけ比べる
            diff = [(d, m, p) for d, m, p in diff if ('burnable' in m) != ('burnable' in p) or [x for x in p if x != 'burnable']]
            unk = sorted(u['from'] for u in c['unknown']); assert all(u['from'] == u['to'] for u in c['unknown'])
            tbl = sorted(d for d, cs in r['cal'].items() if 'non_burnable' in cs)
            east = A[('高崎', '栄町(主要地方道前橋高崎線より東側)')]
            calside = sorted(d for d, cs in east['cal'].items() if 'non_burnable' in cs)
            print('栄町 (西側): unknown', len(unk), '日。表の第1・3水', len(tbl), '日 + カレンダーの第1・3月', len(calside), '日 の和集合と一致:', unk == sorted(set(tbl) | set(calside)))
        if diff:
            bad += len(diff); print('不一致', cid, a, diff[:5], '...' if len(diff) > 5 else '')
    if c.get('unknown') and cid != 'tu-fr-nb-unknown':
        bad += 1; print('unknown あり', cid)
missing = [k for k in A2 if k not in seen]
print('PR の area', n_area, '/ 表の項目', len(A2), '/ 対応した数', len(seen))
print('PR にあって表に無い area:', extra)
print('表にあって PR に無い項目:', missing)

# 倉渕: カレンダーの塗りと PR
KU = {'kurabuchi-mo-th-we1': ('burn_1246', 0), 'kurabuchi-mo-th-we2': ('burn_1246', 1), 'kurabuchi-mo-th-we3': ('burn_1246', 2),
      'kurabuchi-tu-fr-we2': ('burn_3578', 1), 'kurabuchi-tu-fr-we3': ('burn_3578', 2), 'kurabuchi-tu-fr-we4': ('burn_3578', 3)}
# 区 → (可燃の組, 不燃の週)。凡例と、紫のマス 48 個の目視 (月の 1〜4 番目の紫 = 1区2区 / 3区4区 / 5区6区 / 7区8区) による
WARD = {1: ('burn_1246', 0), 2: ('burn_1246', 0), 3: ('burn_3578', 1), 4: ('burn_1246', 1), 5: ('burn_3578', 2), 6: ('burn_1246', 2), 7: ('burn_3578', 3), 8: ('burn_3578', 3)}
nb_by_month = {}
for d in DAYS:
    if 'nonburn' in ku[d]: nb_by_month.setdefault(d[:7], []).append(d)
assert all(len(v) == 4 for v in nb_by_month.values()) and len(nb_by_month) == 12
kbad = 0
RES = ['paper', 'pet_bottle', 'beverage_can', 'glass_bottle', 'spray_can', 'hazardous']
for cid, (bk, wk) in KU.items():
    c = pr[cid]
    for a in c['areas']:
        w = int(re.search(r'(\d)区', a).group(1)); assert WARD[w] == (bk, wk), a
    for d in DAYS:
        exp = set()
        if bk in ku[d]: exp.add('burnable')
        if d in [v[wk] for v in nb_by_month.values()]: exp.add('non_burnable')
        if 'resource' in ku[d]: exp |= set(RES)
        got = set(c['cal'].get(d, []))
        if exp != got: kbad += 1; print('倉渕 不一致', cid, d, sorted(exp), sorted(got))
print('倉渕のカレンダー ↔ PR: 6 course × 365 日、不一致', kbad)
print('表 ↔ PR: 不一致 (area × 日)', bad)
tot = sum(len(v) for c in pr.values() for v in c['cal'].values())
print('PR: course', len(pr), '収集日 延べ', sum(len(c['cal']) for c in pr.values()), '(日付, 種別) 組', tot)
