# 旭川市 A2 年間版カレンダーの 50dpi 画像 (research/<パターン>_{t,b}.jpg) を画素の色で読む (読み方 1)。
# 月の枠と週の行は暗い罫線の画素から自前で探す。日付はマスの位置 (行・曜日の列) から暦で決める。
# 色: 黄=燃やせる(Y) 水=缶びん金物(B) 桃=プラ・ペット(P) 緑=燃やせない(G) 灰=乾電池等(S) 茶=紙製容器・段ボール(T)
# 使い方: python3 -I read_jpg.py <research dir> <out.json> [--debug]
import sys, json, datetime as dt, calendar
import numpy as np
from PIL import Image
R, OUT = sys.argv[1], sys.argv[2]
DEBUG = '--debug' in sys.argv
TH = 12
PAT = ['1-A','1-B','2-A','2-B','3-A','3-B','4-A','4-B','5','6','7']
MONTHS = {'t': [(2026,m) for m in range(4,10)], 'b': [(2026,10),(2026,11),(2026,12),(2027,1),(2027,2),(2027,3)]}

def classes(a):
    r, g, b = a[...,0], a[...,1], a[...,2]
    out = {}
    out['Y'] = (r>215)&(g>205)&(b<150)
    out['B'] = (r>90)&(r<185)&(g>160)&(g<225)&(b>205)
    out['P'] = (r>215)&(g>125)&(g<190)&(b>175)
    out['G'] = (r<125)&(g>140)&(b<125)
    out['T'] = (r>190)&(r<235)&(g>150)&(g<200)&(b>95)&(b<165)&(r-b>45)
    out['S'] = (abs(r-g)<10)&(abs(g-b)<10)&(r>188)&(r<222)
    return out

def runs(mask, minlen=1):
    res, s = [], None
    for i, v in enumerate(list(mask)+[False]):
        if v and s is None: s = i
        if not v and s is not None:
            if i-s >= minlen: res.append((s, i-1))
            s = None
    return res

def read(pat, side):
    a = np.asarray(Image.open(f'{R}/{pat}_{side}.jpg').convert('RGB')).astype(int)
    H, W, _ = a.shape
    lum = a.sum(axis=2)
    dark = lum < 420
    # 見出しの灰 (231 前後) の帯を探す: 灰の画素が多い行
    hg = (abs(a[...,0]-a[...,1])<8)&(abs(a[...,1]-a[...,2])<8)&(a[...,0]>222)&(a[...,0]<240)
    rows = runs(hg[:, :].sum(axis=1) > W*0.45, 4)
    rows = [r for r in rows if r[0] > H*0.5]
    assert len(rows) == 2, (pat, side, rows)
    res = {}
    for bi, (hy0, hy1) in enumerate(rows):
        ym = (hy0+hy1)//2
        # 月の枠: 見出しの帯の中で灰か色か暗い画素が続く x の区間 (月と月の間は白)
        nonwhite = (lum[hy0:hy1+1] < 735).mean(axis=0) > 0.5
        # 日・土の見出しは白地なので、見出しの帯の上の太い罫線で枠を取る
        top = None
        for y in range(hy0-1, hy0-8, -1):
            if dark[y].sum() > W*0.6: top = y; break
        assert top is not None, (pat, side, 'top line')
        blocks = runs(dark[top], 150)
        # 罫線が途切れた小さな隙間をつなぐ
        assert len(blocks) == 3, (pat, side, blocks)
        for mi, (x0, x1) in enumerate(blocks):
            y, m = MONTHS[side][bi*3+mi]
            # 縦の罫線: 見出しの帯で暗い列
            vd = dark[hy0+1:hy1, x0:x1+1].mean(axis=0) > 0.6
            vl = [x0+(s+e)/2 for s, e in runs(vd)]
            # 文字の縦棒を拾わないよう、見出しの下 100px でも暗い列だけ残す
            vl = [x for x in vl if dark[hy1+2:hy1+100, int(round(x))-1:int(round(x))+2].any(axis=1).mean() > 0.8]
            assert len(vl) == 8, (pat, side, y, m, vl)
            # 横の罫線: 枠の幅の 85% 以上が暗い行
            hd = dark[hy1-2:hy1+200, x0:x1+1].mean(axis=1) > 0.85
            hl = [hy1-2+(s+e)/2 for s, e in runs(hd)]
            # 行の高さがそろっている間だけを週の行とする
            first = calendar.weekday(y, m, 1); first = (first+1) % 7
            ndays = calendar.monthrange(y, m)[1]
            nweeks = (first+ndays+6)//7
            if len(hl) < nweeks+1:
                # 6 行目は左のマスだけ (お知らせ欄と同居): 行の高さで延長する
                hgt = np.mean(np.diff(hl[:nweeks]))
                while len(hl) < nweeks+1: hl.append(hl[-1]+hgt)
            hs = np.diff(hl[:nweeks+1])
            assert max(hs)-min(hs) < 4, (pat, side, y, m, hl)
            for w in range(nweeks):
                for c in range(7):
                    d = w*7+c-first+1
                    cx0, cx1 = int(round(vl[c]))+2, int(round(vl[c+1]))-1
                    cy0, cy1 = int(round(hl[w]))+2, int(round(hl[w+1]))-1
                    cell = a[cy0:cy1, cx0:cx1]
                    cl = classes(cell)
                    # 文字の縁 (数字・祝日名) を数えないよう、左右 2 画素ずつも同じ色の画素だけ数える (横 5 連)
                    fr = {}
                    for k, v in cl.items():
                        e = v[:, 2:-2] & v[:, :-4] & v[:, 1:-3] & v[:, 3:-1] & v[:, 4:]
                        fr[k] = int(e.sum())
                    # 灰 (乾電池等) は祝日のマスで祝日名の文字に削られて少なくなるので、しきい値を下げる (祝日のマスの実測 4〜13、灰の無いマスは 3 以下)
                    marks = sorted(k for k, v in fr.items() if v >= (4 if k == 'S' else TH))
                    if d < 1 or d > ndays:
                        if w < nweeks and marks and not (w == nweeks-1): raise SystemExit(f'{pat} {y}-{m} 日付の無いマスに色 {w},{c} {fr}')
                        continue
                    res[str(dt.date(y, m, d))] = {'m': marks, 'f': {k: v for k, v in fr.items() if v}}
    return res

out = {}
for p in PAT:
    cells = {}
    for s in 'tb': cells.update(read(p, s))
    assert len(cells) == 365, (p, len(cells))
    out[p] = dict(sorted(cells.items()))
    # あいまいな割合 (しきい値の近く) を報告
    amb = [(d, k, v) for d, c in cells.items() for k, v in c['f'].items() if 4 <= v < 30]
    hist = sorted(v for c in cells.values() for v in c['f'].values())
    print(p, 'days', len(cells), 'ambiguous', amb, 'min over TH', min(v for v in hist if v >= TH), 'max under', max([v for v in hist if v < TH] or [0]))
json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=0)
