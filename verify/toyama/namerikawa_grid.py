# 滑川市カレンダー (画像) の罫線を探す。各列/行で黒の連続長の最大を測る。
import sys, numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('L')) < 120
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
    return [(x+y)//2 for x, y in out]
v = maxrun(a); h = maxrun(a.T)
print('V', runs([i for i in range(len(v)) if v[i] > int(sys.argv[2])]))
print('H', runs([i for i in range(len(h)) if h[i] > int(sys.argv[3])]))
