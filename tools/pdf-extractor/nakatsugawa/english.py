#!/usr/bin/env python3
"""照合用: 英語版カレンダー (804eigoban.pdf) の表をテキスト層から読む。

日本語版とは別に組まれた 1 枚で、全地区の行が日本語版と同じ順に並ぶ (中津地区 → 恵北地区)。
数字は文字として入っているので、字形で読む日本語版 (extract.py) とは読み方が別の道になる。

  行   月の列に数字が 4 つ以上並ぶ y。行の種類は同じ高さの左端の語 (Noncombustible / Resources /
       Harmful / Storage / （Resources) で決める
  列   Apr. 〜 Mar. の見出しの x
  燃えるごみの曜日  右端の欄。欄の区切りは表の右端まで伸びた横罫 (x1 > 1100)、
       欄の中の「Ｍｏｎ．」「Ｔｕｅ．」で曜日の組を決める

出力: {"rows": [{"top", "kind", "cells": [12], "burnable": "MO,TH" | "TU,FR"}]}
"""
import json
import sys

import pdfplumber

KINDS = {'Noncombustible': 'NB', 'Resources': 'RES', 'Harmful': 'HZ', 'Harmfulwaste': 'HZ',
         'Storage': 'WAREHOUSE', '（Resources': 'WAREHOUSE'}
MONTHS = ['Apr.', 'May.', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.', 'Jan.', 'Feb.', 'Mar.']

p = pdfplumber.open(sys.argv[1]).pages[0]
ws = p.extract_words()
head = {w['text']: (w['x0'] + w['x1']) / 2 for w in ws if w['text'] in MONTHS}
if len(head) != 12:
    raise SystemExit(f'月の見出しが {len(head)} 個')
cols = [head[m] for m in MONTHS]
nums = [w for w in ws if w['text'].isdigit() and w['x0'] > cols[0] - 25 and w['x1'] < cols[-1] + 25]
lines = []
for w in sorted(nums, key=lambda w: (w['top'], w['x0'])):
    if lines and abs(lines[-1][0]['top'] - w['top']) < 3:
        lines[-1].append(w)
    else:
        lines.append([w])
seps = sorted(r['top'] for r in p.rects if r['x1'] > 1100 and r['bottom'] - r['top'] < 3)
labels = [w for w in ws if w['text'] in ('Ｍｏｎ．', 'Ｔｕｅ．')]
rows = []
for ln in lines:
    if len(ln) < 4:
        raise SystemExit(f'数字が {len(ln)} 個しか無い行 top={ln[0]["top"]:.1f}')
    top = ln[0]['top']
    cells = [None] * 12
    for w in ln:
        xc = (w['x0'] + w['x1']) / 2
        i = min(range(12), key=lambda i: abs(cols[i] - xc))
        if abs(cols[i] - xc) > 12 or cells[i] is not None:
            raise SystemExit(f'列に乗らない数字 {w["text"]} x={xc:.1f} top={top:.1f}')
        cells[i] = int(w['text'])
    kw = [w for w in ws if w['x0'] < cols[0] - 60 and w['x0'] > 370 and abs(w['top'] - top) < 8 and w['text'] in KINDS]
    if not kw:
        raise SystemExit(f'行の種類が読めない top={top:.1f}')
    kind = KINDS[min(kw, key=lambda w: abs(w['top'] - top))['text']]
    lo = max([s for s in seps if s < top], default=None)
    hi = min([s for s in seps if s > top], default=None)
    lab = [l['text'] for l in labels if lo is not None and hi is not None and lo < l['top'] < hi]
    if len(lab) != 1:
        raise SystemExit(f'燃えるごみの欄が読めない top={top:.1f} {lab}')
    rows.append(dict(top=round(top, 1), kind=kind, cells=cells,
                     burnable='MO,TH' if lab[0] == 'Ｍｏｎ．' else 'TU,FR'))
print(json.dumps({'rows': rows}, ensure_ascii=False))
