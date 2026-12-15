#!/usr/bin/env python3 -I
"""2 通り目の読み: PDF を画像にして (pypdfium2、2 倍)、各マスの日付の後ろのアイコンの色を画素で数える。
文字層の文字 (品目名) は使わない。使うのは月の枠の位置 (曜日見出しの「日」)・日付の数字の上端の位置・暦だけ。
色 → 品目は、同じ PDF の上の凡例 (アイコンの色とその右の名前) から読む。
休止は、日付の数字の上端のすぐ上 (2pt の帯) にある赤 (×印の線の端。数字はそこに届かない) で見る。
使い方: python3 -I parse_color.py <PDF のディレクトリ> <chars のディレクトリ> colors.json
"""
import sys, os, json, glob, datetime, collections
from multiprocessing import Pool
import numpy as np, pypdfium2

S = 2
ROW0, PITCH, COLW = 17.3, 37.9, 32.0
MONTHS = [(2026, m) for m in range(4, 13)] + [(2027, 1), (2027, 2), (2027, 3)]
PAL = {'pink': (238, 135, 180), 'yellow': (250, 190, 0), 'green': (143, 195, 31), 'cyan': (0, 185, 239),
       'orange': (237, 108, 0), 'purple': (143, 130, 188), 'grey': (167, 170, 169)}
RED = (230, 0, 18)

def count(a, x0, y0, x1, y1):
    sub = a[int(round(y0 * S)):int(round(y1 * S)), int(round(x0 * S)):int(round(x1 * S))].reshape(-1, 3).astype(int)
    out = {}
    for k, v in list(PAL.items()) + [('red', RED)]:
        out[k] = int((np.abs(sub - np.array(v)).sum(axis=1) <= 6).sum())
    return out

def one(args):
    pdf, cj = args
    name = os.path.basename(pdf)[:-4]
    a = np.array(pypdfium2.PdfDocument(pdf)[0].render(scale=S).to_pil().convert('RGB'))
    chars = [c for c in json.load(open(cj))['chars'] if c['text'].strip()]
    heads = [c for c in chars if abs(c['size'] - 12) < 0.1 and c['text'] == '日' and c['fill'] and c['fill'][0] > 0.8 and c['fill'][1] < 0.2
             and c['font'] == 'GothicMB101Pro-Bold' and 100 < c['top'] < 700 and c['x0'] < 960]
    assert len(heads) == 12
    heads.sort(key=lambda c: (round(c['top'] / 50), c['x0']))
    days = {}
    for (y, m), h in zip(MONTHS, heads):
        xs = (h['x0'] + h['x1']) / 2; ht = h['top']
        first = datetime.date(y, m, 1); w0 = (first.weekday() + 1) % 7
        ndays = (datetime.date(y + (m == 12), m % 12 + 1, 1) - first).days
        for dd in range(1, ndays + 1):
            i = w0 + dd - 1; r, col = divmod(i, 7)
            split = r == 5 or (r == 4 and dd + 7 <= ndays)
            cx = xs + col * COLW; ry = ht + ROW0 + min(r, 4) * PITCH
            if not split:
                c = count(a, cx - 15.5, ry - 2.5, cx + 15.5, ry + 18.5)
                tops = [ch['top'] for ch in chars if abs(ch['size'] - 20) < 0.1 and abs(ch['top'] - ry) < 3 and abs((ch['x0'] + ch['x1']) / 2 - cx) < 14]
                assert tops and max(tops) - min(tops) < 0.01, (name, y, m, dd, tops)
                # ×印は数字の字面より 2pt 上から始まる (字面は文字枠の上端 +1pt から)。その帯に赤があれば休止
                corners = count(a, cx - 14, tops[0] - 1.25, cx + 14, tops[0] + 0.25)['red']
            else:
                # 割ったマス: 上段左 (d) は中心の左上、下段右 (d+7) は右下。対角線で半分に分けて数える
                sub = {}
                ys = np.arange(int(round((ry - 8) * S)), int(round((ry + 26) * S)))
                x0 = int(round((cx - 16) * S)); x1 = int(round((cx + 16) * S))
                blk = a[ys[0]:ys[-1] + 1, x0:x1].astype(int)
                hh, ww = blk.shape[:2]
                yy, xx = np.mgrid[0:hh, 0:ww]
                upper = (xx / ww + yy / hh) < 1.0
                mask = upper if r == 4 else ~upper
                px = blk[mask]
                c = {k: int((np.abs(px - np.array(v)).sum(axis=1) <= 6).sum()) for k, v in PAL.items()}
                c['red'] = 0; corners = -1
            days[f'{y}-{m:02d}-{dd:02d}'] = dict(c=c, corners=corners, split=split)
    # 凡例: 上の枠 (x 280〜600, y 28〜98) の 17pt の文字を行と塊に分け、各塊の左 22pt の色を数える
    leg = [c for c in chars if abs(c['size'] - 17) < 0.6 and 28 < c['top'] < 98 and 280 < c['x0'] < 600 and c['fill'] != [1.0, 1.0, 1.0]]
    leg.sort(key=lambda c: (round(c['top'] / 8), c['x0']))
    items = []
    for c in leg:
        if items and abs(items[-1]['top'] - c['top']) < 4 and c['x0'] - items[-1]['x1'] < 14:
            items[-1]['t'] += c['text']; items[-1]['x1'] = c['x1']
        else:
            items.append(dict(t=c['text'], x0=c['x0'], x1=c['x1'], top=c['top'], bottom=c['bottom']))
    legend = []
    for it in items:
        cc = count(a, it['x0'] - 24, it['top'] - 3, it['x0'] - 1, it['bottom'] + 3)
        cc.pop('red')
        best = max(cc, key=cc.get)
        assert cc[best] > 150 and sorted(cc.values())[-2] < 30, (name, it, cc)
        legend.append((it['t'], best))
    return name, dict(days=days, legend=legend)

if __name__ == '__main__':
    src, cj, outp = sys.argv[1:4]
    files = sorted(glob.glob(os.path.join(src, '2026*.pdf')))
    res = {}
    with Pool(4) as pool:
        for name, r in pool.imap(one, [(f, os.path.join(cj, os.path.basename(f)[:-4] + '.json')) for f in files]):
            res[name] = r; print(name, r['legend'], file=sys.stderr, flush=True)
    json.dump(res, open(outp, 'w'), ensure_ascii=False)
