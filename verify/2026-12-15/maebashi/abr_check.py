#!/usr/bin/env python3
"""PR の areas の yomi / machiaza_id を同梱 ABR 町字マスター (pref10、前橋市 lg_code 102016) と突き合わせる。

使い方: python3 -I abr_check.py <PR の作業ツリー> <areas_cmp.json>
"""
import sys, zipfile, csv, io, re, json, collections

root = sys.argv[1]
pr = json.load(open(sys.argv[2]))['pr']
z = zipfile.ZipFile(root + '/data/abr/mt_town_fullset_pref10.csv.zip')
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), encoding='utf8')))
mb = [r for r in rows if r['lg_code'] == '102016']


def kana(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)


Z2H = str.maketrans('一二三四五六七八九', '123456789')
abr = {}
for r in mb:
    ch = r['chome'] or ''
    chn = re.sub(r'^(.)丁目$', lambda m: m.group(1).translate(Z2H) + '丁目', ch)
    abr[r['machiaza_id']] = dict(name=(r['oaza_cho'] or '') + chn + (r['koaza'] or ''), oaza=r['oaza_cho'], chome=ch, koaza=r['koaza'],
                                 oyomi=kana(r['oaza_cho_kana'] or ''), cyomi=kana(r['chome_kana'] or ''),
                                 end=r.get('abolition_date') or r.get('efct_date_end') or '')
print('ABR 前橋市', len(abr), '行。小字つき', sum(1 for a in abr.values() if a['koaza']), '/ 廃止日つき', sum(1 for a in abr.values() if a['end']))
print('列:', list(mb[0].keys()))
byname = collections.defaultdict(list)
for i, a in abr.items():
    byname[a['name']].append(i)
bad = 0
usedid = collections.Counter()
noid = []
for n, a in sorted(pr.items()):
    base = re.sub(r'（.*）$', '', n)
    if 'machiaza_id' not in a:
        noid.append((n, a.get('yomi')))
        if base in byname:
            print('ABR に同名があるのに id なし:', n, byname[base])
        continue
    lg, mid = a['machiaza_id'].split('-')
    r = abr.get(mid)
    usedid[mid] += 1
    if lg != '102016' or r is None:
        bad += 1
        print('id が ABR に無い:', n, a['machiaza_id'])
        continue
    if r['name'] != base:
        # 括弧つきの例外で、町の全体 (丁目なし) の id を付けたもの等
        print('名前が違う: PR %s (No.%s) ↔ ABR %s %s' % (n, a['course'], mid, r['name']))
        if not ('（' in n and (r['oaza'] == base or r['name'] == base)):
            bad += 1
    if a.get('yomi') != r['oyomi']:
        bad += 1
        print('yomi が違う:', n, a.get('yomi'), r['oyomi'], r['cyomi'])
    if r['end']:
        print('廃止日つきの町字:', n, r)
print('PR area', len(pr), '/ id あり', len(pr) - len(noid), '/ id なし', noid)
print('yomi・id の誤り', bad)
rest = sorted((a['name'], i) for i, a in abr.items() if i not in usedid)
print('ABR の町字で PR のどの area の id にもなっていないもの', len(rest), ':', '、'.join('%s' % x[0] for x in rest))
dup = [(abr[i]['name'], c) for i, c in usedid.items() if c > 1]
print('同じ id を持つ area が複数:', dup)
