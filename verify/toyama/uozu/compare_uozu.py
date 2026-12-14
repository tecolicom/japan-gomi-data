# 自分の読み取り (cal_*.json + 対照表 + 山手4地区の目読み) と PR の展開を、町字ごと・日ごとに比べる
import json, sys, datetime as dt
D = sys.argv[1]
pr = json.load(open(f'{D}/pr.json')); tai = json.load(open(f'{D}/taisho.json'))
LAB = {'可燃': 'B', 'ビニ・プラ': 'V', '金物・粗大': 'K', 'びん・缶': 'G', '容器・資源': 'Y', '容器包装': 'Y'}
PDF = {'078276': ['大町', '村木'], '078277': ['下中島', '上中島'], '078278': ['松倉'], '078279': ['上野方'], '078280': ['本江'],
       '078281': ['片貝'], '078282': ['加積'], '078283': ['道下'], '078284': ['経田'], '078285': ['天神', '西布施']}
YAMATE = ['鉢', '虎谷', '小菅沼', '池谷']  # 松倉の凡例「※鉢、虎谷、小菅沼、池谷は週1回 (水曜日) 収集」と 078314 の題
def days():
    d = dt.date(2026, 4, 1)
    while d <= dt.date(2027, 3, 31): yield d; d += dt.timedelta(1)
cal = {}
for f in PDF:
    c = json.load(open(f'{D}/cal_{f}.json'))['cells']
    cal[f] = {d: {LAB[x] for x in v if x in LAB} for d, v in c.items()}
# 斜線セルの手直し (画像で確認): 本江 8/24 は びん・缶 + 容器・資源、8/31 は無し。経田・天神西布施の 8/24・8/31 は両方ビニ・プラ
cal['078280']['2026-08-24'] = {'G', 'Y'}; cal['078280']['2026-08-31'] = set()
for f in ('078284', '078285'):
    cal[f]['2026-08-24'] = {'V'}; cal[f]['2026-08-31'] = {'V'}
# 山手4地区 (078314 を画像で読んだもの)
yam = {}
Y = {'B': '4/1 4/8 4/15 4/22 4/29 5/13 5/20 5/27 6/3 6/10 6/17 6/24 7/1 7/8 7/15 7/22 7/29 8/5 8/12 8/19 8/26 9/2 9/9 9/16 9/23 9/30 10/7 10/14 10/21 10/28 11/4 11/11 11/18 11/25 12/2 12/9 12/16 12/23 1/6 1/13 1/20 1/27 2/3 2/10 2/17 2/24 3/3 3/10 3/17 3/24 3/31',
     'K': '4/14 5/12 6/9 7/14 8/18 9/8 10/13 11/10 12/8 1/12 2/9 3/9',
     'V': '4/21 5/19 6/16 7/21 8/25 9/15 10/20 11/17 12/15 1/19 2/16 3/16'}
for g, s in Y.items():
    for md in s.split():
        m, d = map(int, md.split('/')); yam.setdefault(dt.date(2027 if m < 4 else 2026, m, d).isoformat(), set()).add(g)
# 大菅沼: 片貝のカレンダーから、可燃は水曜だけ、ビニ・プラは第3金曜だけ (片貝の凡例の注記)
osu = {}
for d, v in cal['078281'].items():
    D_ = dt.date.fromisoformat(d); s = set(v)
    if 'B' in s and D_.weekday() != 2: s.discard('B')
    if 'V' in s and not (D_.weekday() == 4 and (D_.day - 1) // 7 == 2): s.discard('V')
    osu[d] = s
mine = {}
for a, v in tai.items():
    if a in YAMATE: mine[a] = ('山手', yam)
    elif a == '大菅沼': mine[a] = ('大菅沼', osu)
    else:
        f = [f for f, ks in PDF.items() if v['ku'] in ks][0]; mine[a] = (f, cal[f])
G = {'burnable': 'B', 'non_burnable': 'V', 'metal': 'K', 'oversized': 'K', 'spray_can': 'K', 'glass_bottle': 'G', 'beverage_can': 'G', 'plastic': 'Y', 'paper': 'Y', 'pet_bottle': 'Y'}
prarea = {}
for k, v in pr.items():
    for a in v['areas']:
        n = a if isinstance(a, str) else a['name']; note = '' if isinstance(a, str) else (a.get('note') or '')
        prarea[f'{n}（{note}）' if n == '三ケ' else n] = k
def key(a): return a if a.startswith('三ケ') else a.split('（')[0]
pm = dict(prarea); pm.pop('三ケ（）', None)
# expand_courses.mjs は note を出さないので、YAML の note (course-7: 片貝、course-2: 住吉) で当てる
pm['三ケ（片貝）'] = '7'; pm['三ケ（住吉）'] = '2'
print('対照表', len(mine), 'PR', len(prarea), '対照表のみ', [a for a in mine if key(a) not in pm], 'PRのみ', sorted(set(pm) - {key(a) for a in mine}))
tot = ok = 0; bad = {}
for a, (src, c) in mine.items():
    k = pm.get(key(a))
    if k is None: continue
    pc = pr[k]['cal']
    for d in days():
        s = d.isoformat(); m = c.get(s, set()); g = {G[x] for x in pc.get(s, [])}
        tot += 1
        if m == g: ok += 1
        else: bad.setdefault((src, k), []).append((s, sorted(m), sorted(g)))
print('町字×日', tot, '一致', ok)
for k, v in bad.items(): print(k, len(v), v[:8])
