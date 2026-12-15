# 旭川市 A4 月別版カレンダー PDF (市街地区 8 パターン × 12 か月) を、塗りの rect の色 (RGB) で読む (読み方 3)。
# 列は曜日見出しの灰の rect 7 個、行は見出しの下からの等間隔 (最初の色マスの高さ) で決め、日付は暦で当てる。
# 使い方: python3 -I read_a4.py <a4 dir> <out.json>
import sys, json, datetime as dt, calendar, pdfplumber
D, OUT = sys.argv[1], sys.argv[2]
PAL = {(1.0,0.95,0.16):'Y', (0.45,0.75,0.92):'B', (0.96,0.68,0.81):'P', (0.13,0.70,0.29):'G', (0.82,0.83,0.84):'S', (0.86,0.73,0.57):'T'}
HEAD = (0.91,0.91,0.92)
def key(c): return tuple(round(float(x), 2) for x in c) if isinstance(c, (tuple, list)) and len(c) == 3 else None
out = {}
for pat in ['1a','1b','2a','2b','3a','3b','4a','4b']:
    cells = {}
    for (y, m) in [(2026, k) for k in range(4, 13)] + [(2027, k) for k in (1, 2, 3)]:
        p = pdfplumber.open(f'{D}/{pat}_{m}.pdf').pages[0]
        assert len(p.chars) == 0
        rects = [r for r in p.rects if r['fill'] and r['width'] > 40 and r['height'] > 20]
        head = sorted([r for r in rects if key(r['non_stroking_color']) == HEAD], key=lambda r: r['x0'])
        assert len(head) == 7, (pat, m, len(head))
        for a, b in zip(head, head[1:]): assert abs(a['x1']-b['x0']) < 1.5
        top = head[0]['bottom']
        first = (calendar.weekday(y, m, 1)+1) % 7
        nd = calendar.monthrange(y, m)[1]
        nweeks = (first+nd+6)//7
        # 横の罫線 (黒の細い線・曲線) から行の高さを得る代わりに、色マスの高さ (全高の最大) を行の高さとする
        body = [r for r in rects if key(r['non_stroking_color']) != HEAD]
        # 白い rect は「色なし」として扱う (描画順で後のものが勝つ)。列に合わない白 (お知らせ欄の下地) は捨てる
        WHITE = (1.0, 1.0, 1.0)
        body = [r for r in body if key(r['non_stroking_color']) != WHITE or any(abs(h['x0']-r['x0']) < 1.5 and abs(h['x1']-r['x1']) < 1.5 for h in head)]
        for r in body: assert key(r['non_stroking_color']) in PAL or key(r['non_stroking_color']) == WHITE, (pat, m, r['non_stroking_color'], r['x0'], r['top'])
        import statistics
        rh = statistics.median(r['height'] for r in body if r['height'] > 60)
        got = {}
        for r in body:
            c = [i for i, h in enumerate(head) if abs(h['x0']-r['x0']) < 1.5 and abs(h['x1']-r['x1']) < 1.5]
            assert len(c) == 1, (pat, m, r['x0'], r['x1'])
            cy = ((r['top']+r['bottom'])/2-top)/rh
            wi = int(cy)
            frac = r['height']/rh
            assert abs(frac-1) < 0.03 or abs(frac-0.5) < 0.03, (pat, m, frac)
            # マスが行の枠に収まっている (行をまたがない)
            assert (r['top']-top)/rh > wi-0.03 and (r['bottom']-top)/rh < wi+1.03, (pat, m, r['top'], r['bottom'])
            d = wi*7+c[0]-first+1
            k = key(r['non_stroking_color'])
            half = [0, 1] if abs(frac-1) < 0.03 else [0 if cy-wi < 0.5 else 1]
            if k != WHITE: assert 1 <= d <= nd, (pat, m, '日付の無いマスに色', wi, c[0])
            for h in half: got[(d, h)] = PAL.get(k)   # 後から描いたものが勝つ
        for d in range(1, nd+1): cells[str(dt.date(y, m, d))] = sorted({got.get((d, h)) for h in (0, 1)} - {None})
    assert len(cells) == 365
    out[pat[0]+'-'+pat[1].upper()] = cells
    print(pat, sum(1 for v in cells.values() if v), 'collection days')
json.dump(out, open(OUT, 'w'), indent=0)
