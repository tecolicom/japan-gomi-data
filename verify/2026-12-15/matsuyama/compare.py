#!/usr/bin/env python3 -I
"""自分の全日展開 (mine.json) と PR の全日展開 (yaml.json) を比べる。
コースは PDF の表題 ↔ course の name で結ぶ。暦は 365 日 × (日付, 種別) の全組。
区域は 町別地区検索一覧の 1 行 (町名, 地区) ↔ PR の area 名。分かれる町「旭町（1）」は PR では「旭町（東雲地区）」。
使い方: python3 -I compare.py mine.json yaml.json
"""
import sys, json, re, datetime, collections, unicodedata
mine = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
N = lambda s: unicodedata.normalize('NFKC', s)
byname = {v['name']: k for k, v in pr.items()}
assert len(byname) == len(pr)
START = datetime.date(2026, 4, 1)
ALL = [(START + datetime.timedelta(days=i)).isoformat() for i in range(365)]
days = pairs = dmis = pmis = cdays = 0; link = {}
for n, v in sorted(mine.items()):
    t = v['title'].replace('／', '・')
    assert t in byname, (n, t)
    c = byname[t]; link[n] = c
    pc = pr[c]['cal']
    assert not pr[c].get('unknown'), (c, pr[c]['unknown'])
    assert set(pc) <= set(ALL) and set(v['cal']) <= set(ALL)
    for d in ALL:
        a, b = set(v['cal'].get(d, [])), set(pc.get(d, []))
        days += 1; pairs += len(a | b); cdays += bool(a | b)
        if a != b:
            dmis += 1; pmis += len(a ^ b)
            print('不一致', c, t, d, '資料', sorted(a), 'PR', sorted(b))
assert sorted(link.values(), key=int) == sorted(pr, key=int)
print(f'コース {len(link)} / PR {len(pr)}、日 {days}、収集日 {cdays}、(日付,種別) {pairs}、不一致 日 {dmis}・組 {pmis}')

# 区域
split = collections.defaultdict(list)
for n, v in mine.items():
    for a in v['areas']:
        m = re.fullmatch(r'(.+?)[（(](\d+)[）)]', a['name'])
        if m: split[m.group(1)].append((int(m.group(2)), a['chiku'], link[n]))
src = {}   # (PR での名前) -> course
for n, v in mine.items():
    for a in v['areas']:
        m = re.fullmatch(r'(.+?)[（(](\d+)[）)]', a['name'])
        key = f"{m.group(1)}（{a['chiku']}地区）" if m else a['name']
        assert key not in src, key
        src[key] = link[n]
pra = {}
for c, v in pr.items():
    for a in v['areas']:
        assert a not in pra, a
        pra[a] = c
island = {link[n] for n, v in mine.items() if v['island']}
pr_main = {a: c for a, c in pra.items() if c not in island}
print('町別地区検索一覧の行', len(src), '(分かれる町', len(split), '・その行', sum(map(len, split.values())), ') PR の本土 area', len(pr_main), '中島地域 area', len(pra) - len(pr_main))
for a in sorted(set(src) - set(pr_main)): print('資料にあり PR に無い:', a, src[a])
for a in sorted(set(pr_main) - set(src)): print('PR にあり資料に無い:', a, pr_main[a])
bad = [(a, src[a], pr_main[a]) for a in src if a in pr_main and src[a] != pr_main[a]]
print('所属コースの違い', len(bad)); [print('  ', x) for x in bad]
for base, rows in sorted(split.items()):
    nums = sorted(r[0] for r in rows)
    if nums != list(range(1, len(nums) + 1)) or len({r[1] for r in rows}) != len(rows): print('分かれる町の番号・地区が変:', base, rows)
print('3 つ以上に分かれる町:', {b: [r[1] for r in sorted(r_)] for b, r_ in split.items() if len(r_) > 2})
print('中島地域の PR area:', {pr[c]['name']: pr[c]['areas'] for c in sorted(island, key=int)})
json.dump(link, open(sys.argv[3], 'w')) if len(sys.argv) > 3 else None
