# 滑川市カレンダー (PDF の中身は 100ppi の画像) を 200dpi で描き、罫線からセルを切り出して、
# セル内の色 (可燃=桃、不燃=灰、資源1=水色、資源2=黄) の画素数で記号を判定する。
# 使い方: python3 -I namerikawa_cells.py <png> <out.json>
import sys, json, datetime as dt, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
dark = im.mean(2) < 120
def maxrun(m):
    best = np.zeros(m.shape[1], int); cur = np.zeros(m.shape[1], int)
    for row in m:
        cur = np.where(row, cur+1, 0); best = np.maximum(best, cur)
    return best
def runs(idx):
    out = []
    for i in idx:
        if out and i-out[-1][1] <= 3: out[-1][1] = i
        else: out.append([i, i])
    return [int((x+y)//2) for x, y in out]
def chains(lines, lo, hi, n):
    res = []
    for s in lines:
        ch = [s]
        while True:
            nx = [l for l in lines if lo <= l-ch[-1] <= hi]
            if not nx: break
            ch.append(nx[0])
        if len(ch) >= n and not any(s in r for r in res): res.append(ch)
    return res
V = runs(np.where(maxrun(dark) > 250)[0]); H = runs(np.where(maxrun(dark.T) > 400)[0])
vc = [c[:8] for c in chains(V, 78, 92, 8)]
hc = chains(H, 90, 103, 6)
assert len(vc) == 3 and len(hc) == 4, (vc, hc)
R, G, B = im[..., 0], im[..., 1], im[..., 2]
cls = {
    'kanen': (R > 195) & (G > 95) & (G < 175) & (B > 130) & (B < 205) & (R-G > 40),
    'funen': (abs(R-G) < 8) & (abs(G-B) < 8) & (R > 196) & (R < 222),
    'shigen1': (G > 212) & (B > 212) & (R > 160) & (R < 218) & (G-R > 10),
    'shigen2': (R > 200) & (G > 200) & (B > 100) & (B < 175),
}
months = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
out = {}; info = []
for i, (y, m) in enumerate(months):
    xs = vc[i % 3]; ys = hc[i // 3]
    first = (dt.date(y, m, 1).weekday()+1) % 7  # 日=0
    nd = (dt.date(y+(m == 12), m % 12+1, 1)-dt.date(y, m, 1)).days
    rows = (first+nd-1)//7+1
    sixth = len(ys) >= 7 and rows == 6 and (first+nd-1) % 7 > 0  # 6 行目に日曜以外もある
    info.append((y, m, rows, len(ys)-1))
    for d in range(1, nd+1):
        r, c = divmod(first+d-1, 7)
        if r == 5 and not sixth: r = 4  # 24/31 の斜線セル
        x0, x1, y0, y1 = xs[c]+5, xs[c+1]-5, ys[r]+5, ys[r+1]-5
        cnt = {k: int(v[y0:y1, x0:x1].sum()) for k, v in cls.items()}
        out[str(dt.date(y, m, d))] = cnt
json.dump({'cells': out, 'grid': {'V': vc, 'H': hc}, 'info': info}, open(sys.argv[2], 'w'), indent=0)
