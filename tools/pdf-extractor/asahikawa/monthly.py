# 照合用: A4 月別カレンダー PDF (1 か月 1 ページ、RGB) を画像にし、日付のマスの上半分・下半分の色を画素で読む。
#
# extract.py (A2 年間版の rect の CMYK を読む) とは別の読み方にしてある:
#   - 色は PDF の図形ではなく、poppler (pdftoppm) で描いた画像の画素の最頻色から取る
#   - 列は見出しの灰の rect、行は見出しの下から表の外枠までを週の数で割って決める (罫線を数えない)
# 使い方: python monthly.py <pdf> <YYYY-MM>  → stdout に {"YYYY-MM-DD": ["Y","Y"], ...} (上半分, 下半分)
import calendar
import collections
import json
import os
import subprocess
import sys
import tempfile

import pdfplumber
from PIL import Image

REF = {
    'Y': (255, 243, 41),    # 黄
    'B': (114, 191, 234),   # 水色
    'P': (246, 173, 206),   # 桃
    'T': (220, 187, 145),   # 茶
    'G': (33, 178, 75),     # 緑
    'K': (210, 211, 213),   # 灰
    'W': (255, 255, 255),   # 白
}
DPI = 72


def fail(msg):
    sys.exit('monthly.py: ' + msg)


pdf_path, ym = sys.argv[1], sys.argv[2]
year, month = map(int, ym.split('-'))
page = pdfplumber.open(pdf_path).pages[0]


def rgb(o):
    c = o.get('non_stroking_color')
    return tuple(round(x, 2) for x in c) if isinstance(c, (list, tuple)) else c


hdr = [r for r in page.rects if r.get('fill') and rgb(r) == (0.91, 0.91, 0.92) and 35 < r['height'] < 45]
hdr.sort(key=lambda r: r['x0'])
if len(hdr) != 7:
    fail(f'見出しの rect が {len(hdr)} 個')
xs = [r['x0'] for r in hdr] + [hdr[-1]['x1']]
top = hdr[0]['bottom']
# 表の外枠の下端: 見出しの x の範囲を覆う横長の図形のうち一番下 (お知らせの欄の上)
weeks = calendar.Calendar(firstweekday=6).monthdayscalendar(year, month)
# 行の高さは日付の入るマス (色の塗りの高さ) から: 塗りのうち最も高いものが 1 行の高さ
fills = [r for r in page.rects if r.get('fill') and r['top'] >= top - 1 and xs[0] - 1 <= r['x0'] and r['x1'] <= xs[7] + 1]
row_h = max(r['height'] for r in fills if rgb(r) not in ((0.91, 0.91, 0.92),))
if not 60 < row_h < 90:
    fail(f'行の高さが想定外 {row_h}')

with tempfile.TemporaryDirectory() as tmp:
    base = os.path.join(tmp, 'p')
    subprocess.run(['pdftoppm', '-r', str(DPI), '-png', '-singlefile', pdf_path, base], check=True)
    img = Image.open(base + '.png').convert('RGB')
sx = img.width / page.width
sy = img.height / page.height


def classify(x0, y0, x1, y1):
    cnt = collections.Counter()
    for y in range(int(y0 * sy) + 2, int(y1 * sy) - 2):
        for x in range(int(x0 * sx) + 2, int(x1 * sx) - 2):
            p = img.getpixel((x, y))
            best = min(REF, key=lambda k: sum((a - b) ** 2 for a, b in zip(REF[k], p)))
            d = sum((a - b) ** 2 for a, b in zip(REF[best], p))
            if d < 40 ** 2:
                cnt[best] += 1
    total = (int(y1 * sy) - int(y0 * sy) - 4) * (int(x1 * sx) - int(x0 * sx) - 4)
    # 文字はアウトラインで白い縁取りがあるので、白は色の塗りが無いときだけ採る
    colored = [(k, n) for k, n in cnt.most_common() if k != 'W']
    if colored and colored[0][1] > total * 0.2:
        if len(colored) > 1 and colored[1][1] > total * 0.2:
            fail(f'2 色が拮抗 {colored[:2]}')
        return colored[0][0]
    if cnt['W'] > total * 0.5:
        return 'W'
    return '?'


out = {}
for wi, week in enumerate(weeks):
    y0 = top + wi * row_h
    for ci, day in enumerate(week):
        if day == 0:
            continue
        x0, x1 = xs[ci], xs[ci + 1]
        # 日の数字は左上にあるので、マスの右 6 割を見る
        xl = x0 + (x1 - x0) * 0.4
        up = classify(xl, y0, x1, y0 + row_h * 0.5)
        lo = classify(xl, y0 + row_h * 0.5, x1, y0 + row_h)
        out[f'{year:04d}-{month:02d}-{day:02d}'] = [up, lo]
json.dump(out, sys.stdout, sort_keys=True)
