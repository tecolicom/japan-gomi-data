"""PR の area の yomi / machiaza_id を ABR 町字マスター (data/abr pref10、高崎市 102024) と突き合わせる。

使い方: python3 -I abr_check.py <PR 作業ツリー> 
- machiaza_id が ABR にあるか、その町字名が area 名の町名 (括弧・丁目の前) と合うか、yomi が ABR の読みと合うか
- yomi / id の無い area の一覧と、その名前が ABR に (町・旧町名つきで) あるか
- ABR の高崎市の町字のうち、どの area の machiaza_id にも出てこないもの (収録の穴の候補)
"""
import sys, zipfile, csv, io, glob, re, os, unicodedata
import yaml  # PyYAML
wt = sys.argv[1]
z = zipfile.ZipFile(os.path.join(wt, 'data/abr/mt_town_fullset_pref10.csv.zip'))
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8')))
abr = {}
for r in rows:
    if r['lg_code'] != '102024' or r.get('status_flg') == '0': continue
    abr.setdefault(r['machiaza_id'], r)
print('ABR 高崎市 町字', len(abr), '大字町名', len({r['oaza_cho'] for r in abr.values()}))
kata2hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
used = set(); n = 0; noid = []; bad = []
for f in sorted(glob.glob(os.path.join(wt, 'municipalities/gunma/takasaki/2026-04--2027-03/course-*.yaml'))):
    y = yaml.safe_load(open(f, encoding='utf-8'))
    for a in y['metadata']['areas']:
        n += 1
        ids = a.get('machiaza_id')
        if not ids:
            noid.append((os.path.basename(f)[7:-5], a['name'], a.get('yomi'))); continue
        ids = ids if isinstance(ids, list) else [ids]
        assert all(i.startswith('102024-') for i in ids), ids
        ids = [i.split('-')[1] for i in ids]  # PR の書式は <lg_code>-<machiaza_id>
        name = unicodedata.normalize('NFKC', a['name'])
        m = re.match(r'(?:(倉渕|新町|群馬|箕郷|吉井)地域 )?(.*)', name)
        reg, nm = m.group(1), m.group(2)
        base = re.sub(r'\(.*$', '', nm)
        for i in ids:
            used.add(i)
            if i not in abr: bad.append((a['name'], i, 'ABR に無い id')); continue
            r = abr[i]
            full = r['oaza_cho'] + r['chome']
            # 町名の対応: area 名 (丁目つきならそこまで) が ABR の名前と同じ、旧町名つき、または括弧の中の大字
            cands = {base, base + '町', (reg or '') + '町' + base, (reg or '') + '町' + base + '町'}
            if reg in ('倉渕',):
                ok = r['oaza_cho'].startswith('倉渕町') and r['oaza_cho'][3:] in nm
            else:
                ok = full in cands or r['oaza_cho'] in cands or (reg and r['oaza_cho'] in {reg + '町' + re.sub(r'\d*区$|町.*$', '', base), base.replace('金古町', '金古町')})
            if not ok: bad.append((a['name'], i, full))
        r0 = abr.get(ids[0])
        if r0:
            kana = kata2hira(r0['oaza_cho_kana'] + r0.get('chome_kana', ''))
            if a.get('yomi') != kana and a.get('yomi') != kata2hira(r0['oaza_cho_kana']):
                bad.append((a['name'], 'yomi', a.get('yomi'), kana))
print('area', n, 'id あり', n - len(noid), 'id なし', len(noid))
print('要確認 (名前と id / yomi の対応が機械的に取れないもの)', len(bad))
for b in bad: print('  ', b)
print('id なし:')
names = {}
for r in abr.values(): names.setdefault(r['oaza_cho'], r)
for c, nme, yomi in noid:
    b = re.sub(r'（.*$', '', re.sub(r'^.*地域 ', '', nme))
    hit = [k for k in names if k in (b, b + '町') or (len(b) >= 2 and k.endswith(b)) or (len(b) >= 2 and k.endswith(b + '町'))]
    print('  ', c, nme, 'yomi=', yomi, 'ABR 候補', hit)
un = sorted({r['oaza_cho'] for i, r in abr.items() if i not in used} - {abr[i]['oaza_cho'] for i in used if i in abr})
print('どの area の machiaza_id にも出てこない ABR の大字町名', len(un)); print('  ', '、'.join(un))
partial = sorted({r['oaza_cho'] + r['chome'] for i, r in abr.items() if i not in used and r['oaza_cho'] in {abr[j]['oaza_cho'] for j in used if j in abr}})
print('大字町名は出てくるが丁目の id が使われていないもの', len(partial)); print('  ', '、'.join(partial))
