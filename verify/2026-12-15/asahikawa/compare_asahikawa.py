# 検証者の書き起こし (A2 の rect の色 a2.json、地域 areas_mine.json) を PR 側の全日展開 yaml.json と比べる。
# 色 → 種別キー (検証者が A2 の凡例を目で読んで決めた対応。紙パックは語彙に無い):
#   Y 燃やせるごみ = burnable / G 燃やせないごみ = non_burnable / S ガス缶・スプレー缶・ライター, 乾電池・体温計, 蛍光管 = spray_can, hazardous
#   T 紙製容器包装・段ボール = paper / B 空き缶・空きびん・家庭金物(・紙パック) = beverage_can, glass_bottle, metal / P プラ製容器包装・ペットボトル = plastic, pet_bottle
# 使い方: python3 -I compare_asahikawa.py <a2.json> <areas_mine.json> <yaml.json> [--mutate]
import sys, json, re, datetime as dt
MAP = {'Y': ['burnable'], 'G': ['non_burnable'], 'S': ['spray_can', 'hazardous'], 'T': ['paper'],
       'B': ['beverage_can', 'glass_bottle', 'metal'], 'P': ['plastic', 'pet_bottle']}
mine, areas, pr = (json.load(open(f)) for f in sys.argv[1:4])
if '--mutate' in sys.argv:   # PR 側を 1 日書き換えて、不一致が出ることを確かめる
    c = next(iter(pr.values())); d = '2026-07-07'; c['cal'][d] = [k for k in c['cal'].get(d, []) if k != 'burnable'] or ['paper']
    c2 = list(pr.values())[3]; c2['areas'] = c2['areas'][1:]
def pat_of(cid, c):
    m = re.search(r'([1-4]-[AB]|[567])', c.get('name') or '') or re.search(r'([1-4])-?([ab])$|-([567])$', cid)
    assert m, (cid, c.get('name'))
    return m.group(1) if m.re.pattern.startswith('([1-4]-') else (f'{m.group(1)}-{m.group(2).upper()}' if m.group(1) else m.group(3))
bypat = {}
for cid, c in pr.items():
    p = pat_of(cid, c); assert p not in bypat, p; bypat[p] = (cid, c)
assert sorted(bypat) == sorted(mine), (sorted(bypat), sorted(mine))
days = [str(dt.date(2026, 4, 1)+dt.timedelta(i)) for i in range(365)]
tot = bad = pairs = 0
for p in mine:
    cid, c = bypat[p]
    extra = sorted(set(c['cal'])-set(days)); assert not extra, ('期間外', extra[:5])
    if c.get('unknown'): print(p, 'unknown:', c['unknown'])
    for d in days:
        m = sorted(k for s in mine[p][d] for k in MAP[s]); y = sorted(c['cal'].get(d, []))
        tot += 1; pairs += len(m)
        if m != y: bad += 1; print('不一致', p, cid, d, '資料', m, 'PR', y)
print(f'暦: {len(mine)} コース × {len(days)} 日 = {tot} 日、(日付,種別) の組 {pairs}、不一致 {bad} 日')
# 地域
def norm(s): return re.sub(r'\s+', '', s)
am = {}
for a in areas: am.setdefault(a['pattern'], []).append(norm(a['name']))
na = nbad = 0
for p in sorted(mine):
    cid, c = bypat[p]
    ya = [norm(a['name'] if isinstance(a, dict) else a) for a in c['areas']]
    na += len(ya)
    for x in sorted(set(am[p])-set(ya)): nbad += 1; print('地域 資料にあり PR に無い', p, x)
    for x in sorted(set(ya)-set(am[p])): nbad += 1; print('地域 PR にあり資料に無い', p, x)
    if len(ya) != len(am[p]): print('地域の数', p, '資料', len(am[p]), 'PR', len(ya))
print(f'地域: PR {na} / 資料 {len(areas)}、食い違い {nbad}')
