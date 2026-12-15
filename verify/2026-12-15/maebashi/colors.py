#!/usr/bin/env python3
"""2 通り目の読み: PDF 版のマスの札を、文字ではなく札の地色で読む。

使い方: python3 -I colors.py <PDF のディレクトリ> <pos.json> <cal.json>

pypdfium2 で 2 倍に描き、各マスの札の位置 (日の数字の右、数字の上端から 12〜26pt 下) の画素を取り、
白でない画素の割合と、その中央値の色を出す。色は文字の読み (cal.json) を見ずに k 個に分け (近い色をまとめる)、
あとで文字の読みと突き合わせる: 同じ色の群に違う区分が混ざらないか、札なしのマスに色が無いか。
"""
import sys, json, os
import numpy as np
import pypdfium2 as pdfium

src, posp, calp = sys.argv[1:4]
pos = json.load(open(posp))
cal = json.load(open(calp))
S = 2.0
rows = []
for n in sorted(pos, key=int):
    pdf = pdfium.PdfDocument(os.path.join(src, 'r8shimo%02d.pdf' % int(n)))
    img = np.asarray(pdf[0].render(scale=S).to_pil().convert('RGB')).astype(int)
    for date, (x0, top, x1, diag) in sorted(pos[n].items()):
        if diag:
            continue
        a = img[int((top + 12) * S):int((top + 26) * S), int((x0 + 8) * S):int(min(x1 - 2, x0 + 75) * S)]
        px = a.reshape(-1, 3)
        colored = px[(px.max(1) - px.min(1) > 40) | (px.max(1) < 170)]  # 色つき、または濃い灰
        frac = len(colored) / len(px)
        med = tuple(int(v) for v in np.median(colored, axis=0)) if len(colored) else None
        rows.append((n, date, frac, med, cal[n][date]))

# 色の群 (文字の読みを使わない): 札あり = 色つき画素 35% 以上
fr_lab = sorted(r[2] for r in rows if r[4] not in (None, '㊡'))
fr_non = sorted(r[2] for r in rows if r[4] is None)
fr_kyu = sorted(r[2] for r in rows if r[4] == '㊡')
print('色つき画素の割合: 札あり %.2f〜%.2f (%d マス) / 札なし %.2f〜%.2f (%d マス) / ㊡ %.2f〜%.2f (%d マス)' % (
    fr_lab[0], fr_lab[-1], len(fr_lab), fr_non[0], fr_non[-1], len(fr_non), fr_kyu[0], fr_kyu[-1], len(fr_kyu)))
groups = []  # [(代表色, [rows])]
for r in rows:
    if r[2] < 0.35:
        continue
    for g in groups:
        if max(abs(a - b) for a, b in zip(g[0], r[3])) <= 30:
            g[1].append(r)
            break
    else:
        groups.append((r[3], [r]))
bad = 0
for c, rs in groups:
    labs = {}
    for r in rs:
        labs[r[4]] = labs.get(r[4], 0) + 1
    print('色', c, labs)
    if len(labs) != 1:
        bad += 1
labs_seen = {}
for c, rs in groups:
    labs_seen.setdefault(rs[0][4], []).append(c)
print('区分 → 色の群:', {k: v for k, v in labs_seen.items()})
low = [r for r in rows if r[2] < 0.35 and r[4] not in (None, '㊡')]
print('札ありなのに色が薄いマス:', low)
print('色の群に区分が混ざった数:', bad, '/ 1 区分に 2 色以上:', sum(1 for v in labs_seen.values() if len(v) > 1))
