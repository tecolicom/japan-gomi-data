#!/usr/bin/env python3
"""日本語版 PDF (文字がアウトライン) の月×行のマスを、罫線検出 + tesseract OCR で読む。
使い方: ja_ocr.py <pdf> <png 400dpi> > out.json
罫線: 表本体で 90% 以上が非白の画素列/行を罫線とみなす。月の列は罫線 13 本の間。
"""
import sys, json, subprocess, tempfile, os
import numpy as np
from PIL import Image
pdf, png = sys.argv[1], sys.argv[2]
DPI = 400; S = DPI / 72
im = Image.open(png).convert('RGB'); a = np.asarray(im).astype(int)
nonwhite = a.sum(axis=2) < 720

def groups(idx):
    g = []
    for c in idx:
        if g and c - g[-1][-1] <= 2: g[-1].append(c)
        else: g.append([c])
    return [int(np.mean(x)) for x in g]

# 列: 表本体 (y 75..320pt) の縦罫線
band = nonwhite[int(75*S):int(320*S)]
vx = groups([i for i, f in enumerate(band.mean(axis=0)) if f > 0.9])
# 月の列 = 等間隔 (~28.5pt) に並ぶ連続 13 本
best = None
for i in range(len(vx) - 12):
    seg = vx[i:i+13]; d = np.diff(seg) / S
    if all(26 < x < 31 for x in d): best = seg; break
assert best, vx
cols = best
# 行: 罫線は濃淡がまちまちなので使わず、月の列範囲の「濃い画素 (文字)」の横帯を行とみなす
lumall = a.mean(axis=2)
dark = lumall < 110
mb = dark[:, cols[0]+8:cols[-1]-8].any(axis=1)
ys = [i for i in range(int(64*S), int(352*S)) if mb[i]]
bands = []
for y in ys:
    if bands and y - bands[-1][1] <= 4: bands[-1][1] = y
    else: bands.append([y, y])
rows = [(y0 - 8, y1 + 8) for y0, y1 in bands if (y1 - y0) / S > 4]
def ocr(img):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 'c.png'); img.save(p)
        r = subprocess.run(['tesseract', p, '-', '--psm', '7', '-c', 'tessedit_char_whitelist=0123456789'],
                           capture_output=True, text=True)
        return r.stdout.strip()

out = []
for (y0, y1) in rows:
    cells = []
    for x0, x1 in zip(cols, cols[1:]):
        c = a[y0:y1, x0+6:x1-6]
        # 文字=暗い画素 (背景の色地と斜線を除くため輝度で二値化)
        lum = c.mean(axis=2)
        ink = lum < 110
        if ink.sum() < 30: cells.append(None); continue
        b = Image.fromarray(np.where(ink, 0, 255).astype('uint8'))
        b = b.resize((b.width // 2, b.height // 2))
        pad = Image.new('L', (b.width + 60, b.height + 60), 255); pad.paste(b, (30, 30))
        t = ocr(pad)
        cells.append(int(t) if t.isdigit() else ('?' + t))
    out.append({'top_pt': round(y0 / S, 1), 'cells': cells})
json.dump({'pdf': os.path.basename(pdf), 'cols_pt': [round(x/S,1) for x in cols], 'rows': out}, sys.stdout, ensure_ascii=False)
