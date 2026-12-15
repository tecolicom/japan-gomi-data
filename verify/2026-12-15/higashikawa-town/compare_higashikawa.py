#!/usr/bin/env python3
"""東川町: 自分の規則 (model.py) を収録期間の全日に展開し、PR の全日展開 (yaml.json) と area 単位で比べる。
使い方: python3 -I compare_higashikawa.py cells.json yaml.json
"""
import sys, json, datetime as dt, collections
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import model
from model import B, NB, RS, lookup, N

cells = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
model.check_terms(cells)
START, END = dt.date(2026, 4, 1), dt.date(2027, 3, 31)
DAYS = [START + dt.timedelta(i) for i in range((END - START).days + 1)]
assert len(DAYS) == 365
WD = {'MO': 0, 'TU': 1, 'WE': 2, 'TH': 3, 'FR': 4, 'SA': 5}
RES = ['beverage_can', 'cloth', 'glass_bottle', 'paper', 'pet_bottle', 'plastic']
# 内閣府「国民の祝日」(自分で書いた。令和8年・9年)
HOL = {'2026-04-29': '昭和の日', '2026-05-03': '憲法記念日', '2026-05-04': 'みどりの日', '2026-05-05': 'こどもの日',
       '2026-05-06': '休日', '2026-07-20': '海の日', '2026-08-11': '山の日', '2026-09-21': '敬老の日',
       '2026-09-22': '休日', '2026-09-23': '秋分の日', '2026-10-12': 'スポーツの日', '2026-11-03': '文化の日',
       '2026-11-23': '勤労感謝の日', '2027-01-01': '元日', '2027-01-11': '成人の日', '2027-02-11': '建国記念の日',
       '2027-02-23': '天皇誕生日', '2027-03-21': '春分の日', '2027-03-22': '休日'}
YE = {(dt.date(2026, 12, 29) + dt.timedelta(i)).isoformat() for i in range(8)}  # PR が不明にした 12/29〜1/5

def nth(d): return (d.day - 1) // 7 + 1

def expand(b, nb, rs):
    cal = collections.defaultdict(set)
    for d in DAYS:
        k = d.isoformat()
        if b and d.weekday() == WD[b]: cal[k].add('burnable')
        if nb:
            n, w = nb.split('-')
            if d.weekday() == WD[w] and nth(d) == int(n): cal[k].add('non_burnable')
        if rs and d.weekday() == 5 and nth(d) in ({'13': (1, 3), '24': (2, 4)}[rs]): cal[k].update(RES)
    return cal

# 資源の欄に無い 2 つ (PR は 1・3 回目とした推測。ここでは PR の値を使って比べ、別に報告する)
RS_INFER = {N('北7線（西2号〜東8号）'), N('北5線（1号〜東10号）')}
areas = collections.Counter(); tot_days = tot_pairs = mis = 0; unk_mis = 0; rows = []
used_terms = set()
for c, v in pr.items():
    for a in v['areas']:
        areas[N(a)] += 1
        r = {t: lookup(a, t) for t in (B, NB, RS)}
        b, nb, rs = r[B][0], r[NB][0], r[RS][0]
        infer = ''
        if rs is None and N(a) in RS_INFER:
            rs, infer = '13', ' [資源は表に無い→PR の推測 1・3 回目で比較]'
        raw = expand(b, nb, rs)
        # 不明日: 収集のある祝日 + 年末年始
        my_unk = {k for k in raw if k in HOL} | YE
        pr_unk = set()
        for u in v['unknown']:
            d = dt.date.fromisoformat(u['from'])
            while d <= dt.date.fromisoformat(u['to']):
                pr_unk.add(d.isoformat()); d += dt.timedelta(1)
            if u['from'] == u['to']:
                assert f"({HOL[u['from']]})" in u['reason'], (c, u)
        if my_unk != pr_unk:
            unk_mis += 1; print('不明日の違い', c, a, sorted(my_unk - pr_unk), sorted(pr_unk - my_unk))
        mine = {k: s for k, s in raw.items() if k not in my_unk}
        for d in DAYS:
            k = d.isoformat(); x = mine.get(k, set()); y = set(v['cal'].get(k, []))
            tot_days += 1; tot_pairs += len(x | y)
            if x != y:
                mis += 1; print('不一致', c, a, k, sorted(x - y), sorted(y - x))
        rows.append((c, a, b, nb, rs, '; '.join(f'{t}:{r[t][1]}' for t in (B, NB, RS) if r[t][1] != 'ok') + infer))
        # コース名と規則
        nm = v['name']
        jb = {'MO': '月', 'TU': '火', 'WE': '水', 'TH': '木', 'FR': '金', None: '不明'}[b]
        jn = '不明' if nb is None else f"第{nb[0]}{ {'TU':'火','WE':'水','TH':'木','FR':'金'}[nb[2:]] }"
        jr = {'13': '1・3回目', '24': '2・4回目'}[rs]
        assert nm == f'燃やせる{jb} / 燃やせない{jn} / 資源{jr}土', (nm, jb, jn, jr)
for r in rows: print(*r, sep=' | ')
dup = [a for a, n in areas.items() if n > 1]
print(f'コース {len(pr)}, area {sum(areas.values())} (重複 {dup}), area×日 {tot_days}, (日付,種別) 組 {tot_pairs}, 不一致日 {mis}, 不明日の違い {unk_mis}')

# 表の語が PR の area で覆われているか (語 → 当たる area)
print('--- 表の語ごとの area ---')
for t, slot, cell, term, targets in model.TERMS:
    hit = []
    for a in areas:
        p = model.parse_area(a)
        for tg in targets:
            if tg[0] != p[0]: continue
            if p[0] == '名' and tg[1] == p[1]: hit.append(a)
            if p[0] == '号' and p[1] in tg[1] and (tg[2] is None or tg[2] == p[2]): hit.append(a)
            if p[0] == '町' and tg[1] == p[1] and p[2] in tg[2]:
                kind, s = p[3]
                if tg[3] is None or (kind == 'in' and s <= tg[3]): hit.append(a)
    # 町の語は丁目×番がすべて覆われるか
    for tg in targets:
        if tg[0] == '町':
            for ch in tg[2]:
                cov = set(); whole = False
                for a in hit:
                    p = model.parse_area(a)
                    if p[0] == '町' and p[1] == tg[1] and p[2] == ch:
                        if p[3][0] == 'in': cov |= p[3][1]
                        else: whole = True
                if tg[3] is None:
                    if not hit or not any(model.parse_area(a)[1:3] == (tg[1], ch) for a in hit): print('  覆われない', term, tg[1], ch)
                elif not tg[3] <= cov: print('  覆われない番', term, tg[1], ch, sorted(tg[3] - cov))
        if tg[0] == '号':
            for g in tg[1]:
                if not any(model.parse_area(a)[1] == g for a in hit if model.parse_area(a)[0] == '号'): print('  覆われない', term, g)
        if tg[0] == '名' and tg[1] not in hit: print('  覆われない', term, tg[1])
    print(f'{t} {slot} {term}: {len(hit)} area')
