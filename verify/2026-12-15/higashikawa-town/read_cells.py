#!/usr/bin/env python3
"""東川町「ごみ収集日のご案内」(03-gomisyusyubi-2.pdf) を罫線 (rect) で区切ったマスごとに読む。
PR の書き起こし・生成器は見ずに書いた。使い方: python3 -I read_cells.py <pdf> <out.json>
"""
import sys, json, collections
import pdfplumber

pdf, out = sys.argv[1], sys.argv[2]
pg = pdfplumber.open(pdf).pages[0]
# 罫線: 細長い rect。縦線 = 幅 <3、横線 = 高さ <3
V = [(r['x0'], r['top'], r['bottom']) for r in pg.rects if r['x1'] - r['x0'] < 3]
H = [(r['top'], r['x0'], r['x1']) for r in pg.rects if r['bottom'] - r['top'] < 3]

def table(top, bottom):
    xs = sorted({round(x) for x, t, b in V if t >= top - 3 and b <= bottom + 3})
    ys = sorted({round(y) for y, a, b in H if top - 3 <= y <= bottom + 3})
    # 近い線をまとめる
    def merge(v):
        o = []
        for a in v:
            if o and a - o[-1] <= 3: continue
            o.append(a)
        return o
    return merge(xs), merge(ys)

def cell_lines(x0, x1, y0, y1):
    cs = [c for c in pg.chars if x0 <= (c['x0'] + c['x1']) / 2 < x1 and y0 <= (c['top'] + c['bottom']) / 2 < y1]
    rows = collections.defaultdict(list)
    for c in cs:
        rows[round((c['top'] + c['bottom']) / 2 / 4)].append(c)
    # 行をまとめ直す (中心 y が 5pt 以内なら同じ行)
    lines = []
    for c in sorted(cs, key=lambda c: ((c['top'] + c['bottom']) / 2, c['x0'])):
        y = (c['top'] + c['bottom']) / 2
        if lines and abs(lines[-1][0] - y) <= 5:
            lines[-1][1].append(c)
        else:
            lines.append([y, [c]])
    return [''.join(c['text'] for c in sorted(l[1], key=lambda c: c['x0'])) for l in lines]

res = {}
# 3 つの表の縦範囲 (色つき見出し帯の rect から)
bands = sorted((r['top'], r['bottom']) for r in pg.rects if r['bottom'] - r['top'] > 20 and r['x1'] - r['x0'] > 700)
tops = [b[0] for b in bands]
ends = []
for t in tops:
    ends.append(max(b for x, tt, b in V if tt >= t - 3 and tt < t + 40))
names = ['burnable', 'nonburnable', 'resource']
used = 0
for name, t, e in zip(names, tops, ends):
    xs, ys = table(t, e)
    # 資源の表は横線が途中からしか無い → x 範囲を無視して全部の y を使う
    grid = {}
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            ls = cell_lines(xs[i], xs[i + 1], ys[j], ys[j + 1])
            if ls:
                grid[f'c{i}r{j}'] = ls
                used += sum(len(l) for l in ls)
    res[name] = {'xs': xs, 'ys': ys, 'cells': grid}
title = [c for c in pg.chars if c['top'] < tops[0] - 3]
used += len(title)
res['title'] = ''.join(c['text'] for c in title)
res['chars_total'] = len(pg.chars)
res['chars_in_cells'] = used
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
for n in names:
    print('==', n, res[n]['xs'], res[n]['ys'])
    for k, v in res[n]['cells'].items():
        print(' ', k, v)
print('title', res['title'], 'chars', used, '/', len(pg.chars))
