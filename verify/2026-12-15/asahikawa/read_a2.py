# 旭川市 A2 年間版カレンダー PDF (<パターン>_{t,b}.pdf) を、塗りの rect の色 (CMYK) で読む (読み方 2)。
# 月の枠 = 曜日見出しの灰 (K10%) の rect 7 個。行 = 見出しの下からの等間隔 (全高のマスの高さ)。日付は暦で当てる。
# 使い方: python3 -I read_a2.py <a2 dir> <out.json> [パターン ...]
import sys, json, datetime as dt, calendar, statistics, pdfplumber
D, OUT = sys.argv[1], sys.argv[2]
PATS = sys.argv[3:] or ['1-A','1-B','2-A','2-B','3-A','3-B','4-A','4-B','5','6','7']
PAL = {(0,0,0.9,0):'Y', (0.5,0.1,0,0):'B', (0,0.4,0,0):'P', (0.8,0,1,0):'G', (0,0,0,0.2):'S', (0.05,0.2,0.4,0.1):'T'}
HEAD = (0,0,0,0.1); WHITE = (0,0,0,0)
MONTHS = {'t': [(2026,m) for m in range(4,10)], 'b': [(2026,10),(2026,11),(2026,12),(2027,1),(2027,2),(2027,3)]}
def key(c): return tuple(round(float(x), 2) for x in c) if isinstance(c, (tuple, list)) else c
out, unknown = {}, {}
for pat in PATS:
    cells = {}
    for side in 'tb':
        p = pdfplumber.open(f'{D}/{pat}_{side}.pdf').pages[0]
        assert len(p.chars) == 0
        rects = [r for r in p.rects if r['fill'] and r['top'] > p.height*0.5]
        head = [r for r in rects if key(r['non_stroking_color']) == HEAD and 12 < r['height'] < 30 and r['width'] > 15]
        # 見出しを行 (top) でまとめ、x の連続で月に分ける
        tops = sorted(set(round(r['top']) for r in head))
        bands = []
        for t in tops:
            if not bands or t-bands[-1] > 5: bands.append(t)
        assert len(bands) == 2, (pat, side, bands)
        blocks = []
        for b in bands:
            hs = sorted([r for r in head if abs(r['top']-b) < 5], key=lambda r: r['x0'])
            assert len(hs) == 21, (pat, side, len(hs))
            for i in range(3):
                h7 = hs[i*7:i*7+7]
                for a, c in zip(h7, h7[1:]): assert abs(a['x1']-c['x0']) < 1.5, (pat, side, 'header gap')
                blocks.append(h7)
            assert hs[7]['x0']-hs[6]['x1'] > 3 and hs[14]['x0']-hs[13]['x1'] > 3
        for (y, m), h7 in zip(MONTHS[side], blocks):
            x0, x1, top = h7[0]['x0'], h7[6]['x1'], h7[0]['bottom']
            first = (calendar.weekday(y, m, 1)+1) % 7
            nd = calendar.monthrange(y, m)[1]
            nweeks = (first+nd+6)//7
            body = [r for r in rects if r['x0'] > x0-1.5 and r['x1'] < x1+1.5 and top-1 < r['top'] < top+260 and r not in h7
                    and r['width'] > 8 and r['height'] > 8]
            full = [r['height'] for r in body if key(r['non_stroking_color']) in PAL]
            rh = statistics.median(h for h in full if h > 0.75*max(full))   # 最下段だけ少し高い月がある
            assert sum(1 for h in full if abs(h-rh) < 0.6) >= 8, (pat, y, m, rh)
            got = {}
            for r in body:
                k = key(r['non_stroking_color'])
                cy = ((r['top']+r['bottom'])/2-top)/rh
                wi = int(cy)
                if wi >= nweeks: continue      # 月の表の下 (お知らせ欄・広告)
                if k not in PAL and k != WHITE:
                    unknown.setdefault(str(k), []).append((pat, y, m, round(r['x0']), round(r['top']), round(r['width']), round(r['height'])))
                    continue
                c = [i for i, h in enumerate(h7) if h['x0']-1.5 < r['x0'] and r['x1'] < h['x1']+1.5]
                if k == WHITE and len(c) != 1: continue
                assert len(c) == 1, (pat, y, m, 'マスが列をまたぐ', r['x0'], r['x1'])
                assert (r['top']-top)/rh > wi-0.04 and (r['bottom']-top)/rh < wi+1.04, (pat, y, m, 'マスが行をまたぐ', r['top'], r['bottom'])
                d = wi*7+c[0]-first+1
                if k == WHITE:
                    # 白で塗り直し: 重なる範囲の色を消す (描画順)
                    got[d] = [g for g in got.get(d, []) if not (g[1] >= r['x0']-1 and g[2] <= r['x1']+1 and g[3] >= r['top']-1 and g[4] <= r['bottom']+1)]
                    continue
                assert 1 <= d <= nd, (pat, y, m, '日付の無いマスに色', wi, c[0])
                got.setdefault(d, []).append((PAL[k], r['x0'], r['x1'], r['top'], r['bottom']))
            for d in range(1, nd+1): cells[str(dt.date(y, m, d))] = sorted({g[0] for g in got.get(d, [])})
    assert len(cells) == 365
    out[pat] = cells
    print(pat, sum(1 for v in cells.values() if v), 'collection days', flush=True)
json.dump(out, open(OUT, 'w'), indent=0)
print('unknown colours:', {k: (len(v), v[:6]) for k, v in unknown.items()})
