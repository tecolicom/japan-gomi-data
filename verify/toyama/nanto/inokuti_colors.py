# 井口カレンダーの日付セルの背景色を取る (200dpi 画像)。
import json, sys, collections
from PIL import Image
c = json.load(open(sys.argv[1])); im = Image.open(sys.argv[2]).convert('RGB'); k = 200/72
out = {}
for d, (x0, t, x1, b) in c['pos'].items():
    # セルの左端から少し内側、数字の高さの中ほど
    pts = [(x0+3, (t+b)/2), (x1-3, (t+b)/2), (x0+3, t), (x1-3, t)]
    cols = [im.getpixel((int(x*k), int(y*k))) for x, y in pts]
    def name(rgb):
        r, g, bb = rgb
        if r > 235 and g > 235 and bb > 235: return 'white'
        if r > 220 and 150 < g < 200 and bb < 140: return 'orange'
        if r < 200 and g > 200 and bb > 220: return 'blue'
        if 170 < r < 215 and g > 210 and bb < 170: return 'green'
        if r > 230 and g > 220 and bb < 120: return 'yellow'
        return f'?{rgb}'
    out[d] = [name(x) for x in cols]
json.dump(out, open(sys.argv[3], 'w'), indent=0)
print(collections.Counter(tuple(sorted(set(v))) for v in out.values()))
