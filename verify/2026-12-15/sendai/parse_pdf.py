# 区別 PDF「仙台市 生活ごみ収集曜日一覧」を罫線の格子とマスの中の文字から読む。
# PR の extract_pdf.py は見ていない。usage: python3 -I parse_pdf.py <research dir> <out.json>
import sys, re, json, collections
import pdfplumber
FILES = [('01_aoba.pdf', '青葉区'), ('02_miyagino.pdf', '宮城野区'), ('03_wakabayashi.pdf', '若林区'),
         ('04_taihaku.pdf', '太白区'), ('05_izumi.pdf', '泉区')]

def cluster(vals, tol=1.6):
    vals = sorted(vals); out = []
    for v in vals:
        if out and v - out[-1][-1] <= tol: out[-1].append(v)
        else: out.append([v])
    return [sum(c) / len(c) for c in out]

def segs(pg):
    v = []; h = []
    for o in pg.lines + pg.rects + pg.curves:
        x0, x1, t, b = o['x0'], o['x1'], o['top'], o['bottom']
        w, hh = x1 - x0, b - t
        if w < 2 and hh > 3: v.append(((x0 + x1) / 2, t, b))
        elif hh < 2 and w > 3: h.append(((t + b) / 2, x0, x1))
        else:
            # 枠 (rect) は 4 辺に分ける
            if w > 3 and hh > 3:
                v += [(x0, t, b), (x1, t, b)]; h += [(t, x0, x1), (b, x0, x1)]
    return v, h

out = []; meta = {}
for fn, ward in FILES:
    pdf = pdfplumber.open(f'{sys.argv[1]}/{fn}')
    t0 = pdf.pages[0].extract_text()
    meta[ward] = {'date': re.search(r'令和\d+年\d+月\d+日', t0).group(0), 'title': re.search(r'仙台市 生活ごみ収集曜日一覧（(.+?)）', t0).group(0)}
    assert meta[ward]['title'].endswith(f'（{ward}）')
    nward = 0
    for pg in pdf.pages:
        v, h = segs(pg)
        chars = [c for c in pg.chars if c['text'].strip()]
        used = set()
        for half, (xa, xb) in enumerate([(26, 298), (298, 569)]):
            # 表の縦線: この半分にあって長さ 100pt 以上
            xs = cluster([x for x, t, b in v if xa < x < xb and b - t > 100])
            if not xs: continue
            assert len(xs) == 7, (fn, pg.page_number, half, xs)
            ytop = min(t for x, t, b in v if xa < x < xb and b - t > 100)
            ybot = max(b for x, t, b in v if xa < x < xb and b - t > 100)
            ys = cluster([y for y, x0, x1 in h if x0 < xs[-1] - 5 and x1 > xs[0] + 5 and min(x1, xs[-1]) - max(x0, xs[0]) > 200 and ytop - 2 <= y <= ybot + 2])
            for r in range(len(ys) - 1):
                cells = []
                for c in range(6):
                    cc = [(i, ch) for i, ch in enumerate(chars)
                          if xs[c] <= (ch['x0'] + ch['x1']) / 2 < xs[c + 1] and ys[r] <= (ch['top'] + ch['bottom']) / 2 < ys[r + 1]
                          and xa < (ch['x0'] + ch['x1']) / 2 < xb]
                    for i, _ in cc: used.add(i)
                    # マスの中の行 (top) → 左から
                    lines = collections.defaultdict(list)
                    for _, ch in cc: lines[round(ch['top'] / 3)].append(ch)
                    ks = sorted(lines)
                    merged = []
                    for k in ks:
                        if merged and k - merged[-1][0] <= 1: merged[-1][1].extend(lines[k])
                        else: merged.append([k, list(lines[k])])
                    cells.append(''.join(''.join(ch['text'] for ch in sorted(l, key=lambda c: c['x0'])) for _, l in merged))
                if cells[0] == '50音': continue  # 見出し行
                if not any(cells): continue
                out.append({'ward': ward, 'page': pg.page_number, 'half': half, 'kana': cells[0], 'addr': cells[1],
                            'home': cells[2], 'pla': cells[3], 'can': cells[4], 'paper': cells[5]})
                nward += 1
        # 表の範囲 (見出しより下) にあってどのマスにも入らなかった文字が無いこと
        left = [ch for i, ch in enumerate(chars) if i not in used]
        hdr_bottom = max((ch['bottom'] for ch in left if ch['text'] in '50音住所家庭ごみプラスチック資源缶びんペットボトル紙類、・'), default=0)
        stray = ''.join(ch['text'] for ch in left if ch['top'] > hdr_bottom + 30)
        if stray: print('stray', fn, pg.page_number, repr(stray), file=sys.stderr)
    print(ward, nward, meta[ward], file=sys.stderr)
print(len(out), file=sys.stderr)
json.dump({'meta': meta, 'rows': out}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
