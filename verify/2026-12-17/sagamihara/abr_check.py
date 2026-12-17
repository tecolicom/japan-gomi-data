# ABR 町字マスター (同梱版 data/abr/mt_town_fullset_pref14.csv.zip を展開した CSV) と PR の areas を突き合わせる。
# 使い方: python3 -I abr_check.py <CSV> <course dir> <mine dir>
import sys, csv, glob, re, yaml, collections
csvp, cdir, mdir = sys.argv[1:4]
WL = {'midori': '141518', 'chuo': '141526', 'minami': '141534'}
rows = [r for r in csv.DictReader(open(csvp, encoding='utf-8')) if r['lg_code'] in WL.values() and r['status_flg'] != '0']
print('ABR 行', len(rows), '/ machiaza_id だけで uniq', len({r['machiaza_id'] for r in rows}), '/ (lg, id) で uniq', len({(r['lg_code'], r['machiaza_id']) for r in rows}))
by = {(r['lg_code'], r['machiaza_id']): r for r in rows}
k2h = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
kana = collections.defaultdict(set); oaza = collections.defaultdict(set)
for r in rows: kana[(r['lg_code'], r['oaza_cho'])].add(k2h(r['oaza_cho_kana'])); oaza[r['lg_code']].add(r['oaza_cho'])
bad = 0; noid = 0; n = 0
for f in sorted(glob.glob(cdir + '/course-*.yaml')):
    y = yaml.safe_load(open(f, encoding='utf-8')); lg = WL[y['metadata']['course'].split('-')[0]]
    for a in y['metadata']['areas']:
        n += 1; base = re.sub(r'（.*?）', '', a['name']); oz = re.sub(r'\d+丁目$', '', base)
        if a.get('yomi') not in kana.get((lg, oz), ()): print('yomi?', a['name'], a.get('yomi')); bad += 1
        ids = a.get('machiaza_id') or []
        if not ids: noid += 1
        m = re.search(r'(\d+)丁目$', base)
        for i in ids:
            p, mid = i.split('-'); r = by.get((p, mid))
            ok = r and r['oaza_cho'] == oz and ((m is None and not r['chome_number']) or (m and r['chome_number'].lstrip('0') == m[1]))
            if not ok: print('id?', a['name'], i); bad += 1
print('area', n, '問題', bad, 'machiaza_id なし', noid)
for w, lg in WL.items():
    names = set()
    for l in open(f'{mdir}/{w}.txt', encoding='utf-8'):
        if l.strip(): names.add(re.sub(r'\d.*丁目$', '', re.sub(r'（.*?）|【注\d】', '', l.split()[0])))
    print(w, 'ABR にあって表に無い町字:', sorted(oaza[lg] - names), '/ 表にあって ABR に無い:', sorted(names - oaza[lg]))
