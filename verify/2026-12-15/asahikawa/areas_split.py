# areas.py の出力 (表の 1 行 = 1 マス) を、検証者の読みで地域ごとに分ける。
# 1 行に 1 地域のマスは、改行をつないで 1 つの名前にする (括弧の補足を含む)。
# パターン 6・7 のマスは地域を改行で並べているので、括弧の対応を見て地域に分け、
# 「東旭川町（忠別、旭正…）」は「東旭川町忠別」…に展開する (「…を除く」の括弧は展開しない)。
# 使い方: python3 -I areas_split.py <areas_src.json> <out.json>
import sys, json, re
src = json.load(open(sys.argv[1]))
out = []
for r in src:
    lines = r['cell']
    if r['pattern'] not in ('6', '7'):
        out.append({'name': ''.join(lines), 'pattern': r['pattern']}); continue
    # 括弧が閉じるまで行をつなぐ
    items, buf, depth = [], '', 0
    for i, ln in enumerate(lines):
        buf += ln
        if depth == 0 and i+1 < len(lines) and lines[i+1].startswith('（'): continue   # 次の行が括弧の補足
        depth += ln.count('（')-ln.count('）')
        if depth == 0 and not (buf.endswith('町') and buf in ('東旭川町', '神居町')):
            items.append(buf); buf = ''
    assert not buf and depth == 0, buf
    for it in items:
        it = it.replace(' ', '')
        m = re.fullmatch(r'(.+?町)（([^（）]+)）(の一部)?', it)
        if m and '除く' not in it:
            for sub in m.group(2).split('、'):
                out.append({'name': m.group(1)+sub+(m.group(3) or ''), 'pattern': r['pattern'], 'from': it})
        else:
            out.append({'name': it, 'pattern': r['pattern']})
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(out), sorted(Counter(o['pattern'] for o in out).items()))
for o in out:
    if o['pattern'] in ('6', '7'): print(o['pattern'], o['name'])
