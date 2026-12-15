#!/usr/bin/env python3 -I
"""自分の全日展開 (expand.py の mine.json) と PR の全日展開 (expand_all.mjs の yaml.json) を比べる。
usage: python3 -I compare.py mine.json yaml.json <research/29843.html>
"""
import sys, json, re, html, unicodedata, datetime
mine = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
MAP = {'burn': ['burnable'], 'nonburn': ['non_burnable'],
       'cans': ['beverage_can', 'spray_can', 'glass_bottle', 'hazardous'],
       'pla': ['plastic', 'pet_bottle'], 'paper': ['paper']}   # garden・sodai は PR が収録していない
assert sorted(mine) == sorted(pr), (sorted(mine), sorted(pr))
days = []; d = datetime.date(2026, 4, 1)
while d <= datetime.date(2027, 3, 31): days.append(d.isoformat()); d += datetime.timedelta(days=1)
nd = npair = ncol = bad = 0; skipped = {'garden': 0, 'sodai': 0}
for k in mine:
    assert not pr[k].get('unknown'), k
    assert all(x in days for x in pr[k]['cal']), k
    for day in days:
        m = set()
        for c in mine[k]['cal'].get(day, []):
            if c in MAP: m.update(MAP[c])
            else: skipped[c] += 1
        p = set(pr[k]['cal'].get(day, []))
        nd += 1; npair += len(m); ncol += bool(m)
        if m != p:
            bad += 1; print('不一致', k, day, '資料', sorted(m), 'PR', sorted(p))
print('コース', len(mine), '× 日', len(days), '=', nd, '日; 収集日', ncol, '; (日付, 種別) の組', npair, '; 不一致', bad)
print('PR に無い区分 (資料にはある):', skipped)

# 区域: 案内ページ 29843.html の一覧と PDF 最下段
t = open(sys.argv[3], encoding='utf8').read()
rows = re.findall(r'<tr>(.*?)</tr>', t, flags=re.S)
def norm(s): return unicodedata.normalize('NFKC', s).replace(' ', '')
page = {}
for r in rows:
    m = re.search(r'2026_(\d+[AB]?)chiku', r)
    if not m: continue
    cell = html.unescape(re.sub(r'<[^>]+>', '', re.search(r'<t[dh][^>]*>(.*?)</t[dh]>', r, flags=re.S).group(1))).strip()
    page[m.group(1)] = [x.strip() for x in cell.split('、') if x.strip()]
tot = 0; allnames = []
for k in mine:
    pa = pr[k]['areas']; pa = [a if isinstance(a, str) else a['name'] for a in pa]
    pg = page[k]
    # PR は「鏡町（市営錦町住宅を含む）」を name 鏡町 + note に分けている
    pg2 = [re.sub(r'（市営錦町住宅を含む）', '', x) for x in pg]
    tot += len(pa); allnames += pa
    if sorted(map(norm, pa)) != sorted(map(norm, pg2)): print('区域 (案内ページと違う)', k, sorted(set(pa) ^ set(pg2)))
    # PDF 最下段: 読点と改行で切る
    pdf = [x for x in re.split('[、\n]', mine[k]['areas'].replace('収集対象町内会', '')) if x]
    a, b = set(map(norm, pdf)), set(map(norm, pg))
    if a != b: print('PDF と案内ページの表記の違い', k, 'PDF だけ', sorted(a - b), '案内ページだけ', sorted(b - a))
print('区域', tot, '重複', len(allnames) - len(set(allnames)))
