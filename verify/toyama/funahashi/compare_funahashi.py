# 舟橋村 PR #33 の照合: read_cal.py の読み取りと PR の展開 (expand_courses.mjs) を 365 日比べる。
# 使い方: python3 -I compare_funahashi.py <read.json> <pr.json>
import sys, json
cal = json.load(open(sys.argv[1]))['cal']; pr = json.load(open(sys.argv[2]))
M = {'可燃': ['burnable'], '剪定枝': ['burnable'], 'プラ': ['plastic'], '不燃': ['non_burnable'],
     'びん・缶': ['glass_bottle', 'beverage_can'], 'ペット': ['pet_bottle'], 'ペット・紙容器': ['pet_bottle', 'paper'], '古紙類': ['paper']}
got = pr['1']['cal']; ok = 0; bad = []
for d, v in sorted(cal.items()):
    e = sorted({c for x in v for c in M[x]}); g = sorted(got.get(d, []))
    if e == g: ok += 1
    else: bad.append((d, e, g))
print('日', len(cal), '一致', ok, '不一致', len(bad)); [print(' ', *b) for b in bad]
print('PR にあって暦に無い日', sorted(set(got) - set(cal)))
