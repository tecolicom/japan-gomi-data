"""照合 B: calendar.py (pdfplumber・図形の命令) とは別の道具で、マスの絵を読み直す。

- 字の位置は poppler の pdftotext -bbox (calendar.py は pdfplumber)
- 絵は poppler の pdftoppm で 150dpi の画像にして、マスの画素の色を数える (calendar.py は図形の塗り色と大きさ)
  シアンの画素が多い → 燃やせるごみ、マゼンタの画素が多い → 金属・ガラス・粗大、
  マゼンタか黒の画素が少しだけ (袋の縁) → ビニール・プラスチック・ゴム類 (白い袋)、緑の画素 → リサイクルの日 (●)
- 月はページの上から左右 2 列 × 6 段の順 (4 月〜3 月)、列は曜日の見出しの位置で決める

usage: python3 render_check.py <pdf> [<pdf> ...]  → JSON {pdf: {iso: [区分]}}
"""
import datetime as dt
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

DPI = 150
S = DPI / 72
WEEK = '日月火水木金土'
CELL_W = 49.6
DEBUG = False


def words_of(pdf):
    out = subprocess.run(['pdftotext', '-bbox', pdf, '-'], capture_output=True, text=True, check=True).stdout
    ws = []
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', out):
        x0, y0, x1, y1 = map(float, m.groups()[:4])
        ws.append({'x0': x0, 'y0': y0, 'x1': x1, 'y1': y1, 't': html.unescape(m.group(5))})
    return ws


def kind(px):
    r, g, b = px[:3]
    if r < 90 and 120 < g < 215 and b > 200:
        return 'cyan'
    if r > 190 and g < 90 and b > 70:
        return 'magenta'
    if g > 110 and r < 110 and b < 110:
        return 'green'
    if r < 80 and g < 80 and b < 80:
        return 'dark'
    return None


def read(pdf):
    ws = words_of(pdf)
    # 曜日の見出し: 高さ 20 前後の 1 字の曜日。行ごとに 14 個
    hdr = [w for w in ws if w['t'] in WEEK and len(w['t']) == 1 and 18 < w['y1'] - w['y0'] < 26]
    rows = {}
    for w in hdr:
        rows.setdefault(round(w['y0']), []).append(w)
    blocks = []
    for y, r in sorted(rows.items()):
        if len(r) != 14:
            continue
        r.sort(key=lambda w: w['x0'])
        for half in (r[:7], r[7:]):
            mon = half[1]
            left = (mon['x0'] + mon['x1']) / 2 - CELL_W * 1.5
            blocks.append({'y': y, 'left': left, 'hy': half[1]['y1']})
    if len(blocks) != 12:
        raise SystemExit(f'{pdf}: 見出しが {len(blocks)} 個')
    blocks.sort(key=lambda b: (b['y'], b['left']))
    for b, m in zip(blocks, [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]):
        b['month'] = m
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['pdftoppm', '-r', str(DPI), '-png', '-singlefile', pdf, f'{d}/p'], check=True)
        im = Image.open(f'{d}/p.png').convert('RGB')
    # 祝日名など小さい字と、マスの「特」「休」の字は数えない (どれもマゼンタ系の色)
    small = [w for w in ws if w['y1'] - w['y0'] < 10 or w['t'] in ('特', '休')]
    out = {}
    nums = [w for w in ws if re.fullmatch(r'\d{1,2}(/\d{1,2})?', w['t']) and 23 < w['y1'] - w['y0'] < 28]
    for w in nums:
        cx = (w['x0'] + w['x1']) / 2
        cand = [b for b in blocks if b['left'] <= cx < b['left'] + 7 * CELL_W and b['hy'] < (w['y0'] + w['y1']) / 2 < b['hy'] + 6.5 * 20.55]
        if len(cand) != 1:
            continue
        b = cand[0]
        col = int((cx - b['left']) // CELL_W)
        m = b['month']
        y = 2026 if m >= 4 else 2027
        days = [int(t) for t in w['t'].split('/')]
        for dd in days:
            if dt.date(y, m, dd).isoweekday() % 7 != col:
                raise SystemExit(f'{pdf}: {m}/{dd} の列 {col} が暦と違う')
        cell_l = b['left'] + col * CELL_W
        cy = (w["y0"] + w["y1"]) / 2 + 0.5
        cnt = {'cyan': 0, 'magenta': 0, 'green': 0, 'dark': 0}
        # 数字の右 (絵の位置) と数字の後ろ (● の位置) を分けて数える
        for zone, (xa, xb) in (('icon', (w['x1'] + 0.5, cell_l + CELL_W - 2.5)), ('num', (cell_l + 1, w['x1']))):
            for py in range(int((cy - 8) * S), int((cy + 8) * S)):
                for px in range(int(xa * S), int(xb * S)):
                    if any(s['x0'] - 1 <= px / S <= s['x1'] + 1 and s['y0'] - 1 <= py / S <= s['y1'] + 1 for s in small):
                        continue
                    k = kind(im.getpixel((px, py)))
                    if k == 'green':
                        cnt['green'] += 1
                    elif k and zone == 'icon':
                        cnt[k] += 1
        if DEBUG:
            print(m, days, cnt, file=sys.stderr)
        names = []
        if cnt['cyan'] > 150:
            names.append('burnable')
        if cnt['magenta'] > 300:
            names.append('non_burnable_metal')
        elif 30 < cnt['magenta'] + cnt['dark'] <= 300 and cnt['cyan'] <= 150:
            names.append('non_burnable_vinyl')
        if cnt['green'] > 150:
            names.append('recycle')
        if names:
            if len(days) != 1:
                raise SystemExit(f'{pdf}: 2 日分のマス {w["t"]} に絵 {names}')
            out[f'{y}-{m:02d}-{days[0]:02d}'] = sorted(names)
    return out


if __name__ == '__main__':
    print(json.dumps({Path(p).name: read(p) for p in sys.argv[1:]}, ensure_ascii=False))
