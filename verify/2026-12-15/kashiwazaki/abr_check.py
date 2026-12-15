#!/usr/bin/env python3 -I
"""PR の areas の yomi / machiaza_id を同梱 ABR 町字マスター (pref15) と突き合わせる。
usage: python3 -I abr_check.py <repo root (PR worktree)>
"""
import sys, zipfile, csv, io, glob, re, collections, unicodedata
root = sys.argv[1]
z = zipfile.ZipFile(root + '/data/abr/mt_town_fullset_pref15.csv.zip')
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), encoding='utf8')))
kz = [r for r in rows if r['lg_code'] == '152056']
def kana(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
abr = {}
for r in kz:
    name = (r['oaza_cho'] or '') + (r['chome'] or '') + (r['koaza'] or '')
    abr[r['machiaza_id']] = dict(name=name, oaza=r['oaza_cho'], chome=r['chome'], koaza=r['koaza'],
        yomi=kana((r['oaza_cho_kana'] or '') + (r['chome_kana'] or '') + (r['koaza_kana'] or '')), oyomi=kana(r['oaza_cho_kana'] or ''))
print('ABR 柏崎市', len(abr), '行; 大字・町 (oaza_cho) の種類', len(set(a['oaza'] for a in abr.values())))
areas = []
for f in sorted(glob.glob(root + '/municipalities/niigata/kashiwazaki/2026-04--2027-03/course-*.yaml')):
    c = re.search(r'course-(\w+)\.yaml', f).group(1); cur = None
    for line in open(f, encoding='utf8'):
        m = re.match(r'    - name: (.*)', line)
        if m: cur = dict(course=c, name=m.group(1).strip('"')); areas.append(cur); continue
        m = re.match(r'      (yomi|machiaza_id|note): (.*)', line)
        if m and cur: cur[m.group(1)] = m.group(2).strip('"')
        if line.startswith('  period'): break
print('areas', len(areas), 'yomi あり', sum('yomi' in a for a in areas), 'id あり', sum('machiaza_id' in a for a in areas),
      'どちらも無し', sum('yomi' not in a and 'machiaza_id' not in a for a in areas))
bad = 0; used = set()
oz = collections.defaultdict(list)
for i, a in abr.items(): oz[a['oaza'].removeprefix('大字')].append(i)
for a in areas:
    if 'machiaza_id' in a:
        mid = a['machiaza_id'].split('-')[1]; r = abr.get(mid)
        ok = r and r['name'].removeprefix('大字') == a['name'] and r['yomi'].removeprefix('おおあざ') == a.get('yomi')
        if not ok: bad += 1; print('id/yomi 不一致', a, r)
        used.add(r['oaza'].removeprefix('大字') if r else None)
    elif 'yomi' in a:
        ys = set(abr[i]['oyomi'].removeprefix('おおあざ') for i in oz.get(a['name'], []))
        if ys != {a['yomi']}: bad += 1; print('yomi 不一致', a, ys)
        used.add(a['name'])
    else:
        if a['name'] in oz: print('ABR に同名があるのに何も付いていない', a, [abr[i]['name'] for i in oz[a['name']]])
print('yomi / id の誤り', bad)
names = set(a['name'] for a in areas)
rest = sorted(k for k in oz if k not in names)
print('ABR の大字・町で PR の area 名と同名でないもの', len(rest), '/', len(oz)); print('、'.join(rest))
