# PR の course-*.yaml の area の yomi / machiaza_id を ABR 町字マスター (data/abr/ pref01、旭川市) と比べる。
# 使い方: python3 -I abr_check.py <course dir> <mt_town_fullset_pref01.csv.zip>
import sys, glob, zipfile, csv, io, collections, re, unicodedata, yaml
z = zipfile.ZipFile(sys.argv[2])
rows = [r for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8-sig')) if r['city'] == '旭川市']
nf = lambda s: unicodedata.normalize('NFKC', s)
by = collections.defaultdict(list)
for r in rows: by[nf(r['oaza_cho'])].append(r)
kata2hira = lambda s: ''.join(chr(ord(c)-0x60) if 'ァ' <= c <= 'ヶ' else c for c in nf(s))
ids = {r['lg_code']+'-'+r['machiaza_id']: r for r in rows}
ny = ni = 0; seen = collections.Counter()
for f in sorted(glob.glob(sys.argv[1]+'/course-*.yaml')):
    y = yaml.safe_load(open(f))
    for a in y['metadata']['areas']:
        n = nf(a['name'])
        if 'yomi' in a:
            ny += 1
            if n not in by: print('yomi があるが ABR に同名の町字が無い', a['name']); continue
            kana = {kata2hira(r['oaza_cho_kana']) for r in by[n]}
            if a['yomi'] not in kana: print('yomi 不一致', a['name'], a['yomi'], kana)
        elif n in by: print('ABR に同名があるが yomi 無し', y['metadata']['course'], a['name'])
        if 'machiaza_id' in a:
            ni += 1
            if isinstance(a['machiaza_id'], str): a['machiaza_id'] = [a['machiaza_id']]
            want = sorted(r['lg_code']+'-'+r['machiaza_id'] for r in by.get(n, []))
            if sorted(a['machiaza_id']) != want: print('machiaza_id 不一致', a['name'], len(a['machiaza_id']), len(want))
            for i in a['machiaza_id']: seen[i] += 1
            sub = [k for k in by if k != n and re.fullmatch(re.escape(n)+r'(東|西|南|北)?\d+(条|区|線).*', k)]
            if sub: print('machiaza_id を付けたが「N条」などに分かれた同名の町字もある', a['name'], sub[:6])
        elif 'yomi' in a:
            sub = sorted(k for k in by if k != n and k.startswith(n))
            print('yomi だけ (ID 無し)', a['name'], '← 下に', sub[:8])
print('yomi', ny, 'machiaza_id を持つ area', ni, 'ID 延べ', sum(seen.values()), '重複', [k for k, v in seen.items() if v > 1][:5])
