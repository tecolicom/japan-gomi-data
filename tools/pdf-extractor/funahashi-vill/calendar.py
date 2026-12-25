"""舟橋村「令和8年度 家庭ごみ・資源ごみの収集日」(A3 1 枚・画像 PDF) → 日ごとのマスの印 (JSON)。

PDF は Photoshop で書き出した JPEG 1 枚 (1754x2480, 150dpi) で、文字の層も罫線も無い。
JPEG をそのまま取り出し (再圧縮しない)、色でマスを読む。

- 月の枠: 黒い太線 (縦 3×2 本・横 4×2 本) から 12 個の枠を決める
- マスの行: 枠の中の灰色の横線のうち、最後の 6 本 (曜日の帯の下 + 5 本) が等間隔であることを確かめて使う
- マスの列: 枠の幅を 7 等分する。色のついた札がマスの境をまたいだら止める
- 6 週ある月は、最後の行のマスが上下 2 段に割れる (上 = 第 5 週、下 = 第 6 週)。割れ目の線を確かめる

印 (札) は、マスの中の画素を最も近い参照色に割り当てて数える。
  pink  = 可燃 / blue = びん・缶 / fune = 不燃 (灰青) / cyan = プラの枠 / gray = 古紙類の札 / black / white
判定はここでは閾値で決めるが、生の割合も出力し、build.mjs がもう一度確かめる。

使い方: python calendar.py <pdf> > out.json
"""
import calendar
import io
import json
import sys

import numpy as np
import pdfplumber
from PIL import Image

FY = 2026  # 令和8年度: 2026-04 〜 2027-03
MONTHS = [(FY, m) for m in range(4, 13)] + [(FY + 1, m) for m in range(1, 4)]

REF = {
    'white': (252, 252, 252),
    'pink': (201, 111, 162),
    'blue': (100, 152, 212),
    'fune': (196, 202, 218),
    'cyan': (60, 165, 222),
    'gray': (128, 128, 128),
    'black': (12, 12, 14),
}
NAMES = list(REF)
REFS = np.array([REF[k] for k in NAMES], dtype=float)


def fail(msg):
    raise SystemExit(f'calendar.py: {msg}')


def load_image(pdf_path):
    pdf = pdfplumber.open(pdf_path)
    if len(pdf.pages) != 1:
        fail(f'ページ数 {len(pdf.pages)} (1 を想定)')
    page = pdf.pages[0]
    if page.chars or page.lines or page.rects:
        fail('文字や罫線の層がある (画像だけの PDF を想定。版が変わった)')
    if len(page.images) != 1:
        fail(f'画像 {len(page.images)} 個 (1 を想定)')
    st = page.images[0]['stream']
    filt = st.get('Filter')
    if 'DCTDecode' not in str(filt):
        fail(f'画像の圧縮が {filt} (DCTDecode を想定)')
    im = Image.open(io.BytesIO(st.get_rawdata())).convert('RGB')
    if im.size != (1754, 2480):
        fail(f'画像の大きさ {im.size}')
    return np.asarray(im).astype(int)


def clusters(idx, gap=3):
    out = []
    for i in idx:
        if out and i - out[-1][-1] <= gap:
            out[-1].append(i)
        else:
            out.append([i])
    return out


def find_blocks(im):
    dark = im.sum(axis=2) < 200
    H, W = dark.shape
    rows = [c for c in clusters([y for y in range(H) if dark[y].sum() > 1500])]
    cols = [c for c in clusters([x for x in range(W) if dark[:, x].sum() > 1800])]
    # 枠の上下: 先頭のタイトル帯の線を除き、枠ごとに上と下の 2 本
    rows = [c for c in rows if c[0] > 220]
    if len(rows) != 8:
        fail(f'枠の横線 {len(rows)} 本 (8 本を想定): {[(c[0], c[-1]) for c in rows]}')
    if len(cols) != 6:
        fail(f'枠の縦線 {len(cols)} 本 (6 本を想定): {[(c[0], c[-1]) for c in cols]}')
    ys = [(rows[2 * i][0], rows[2 * i + 1][-1]) for i in range(4)]
    xs = [(cols[2 * i][0], cols[2 * i + 1][-1]) for i in range(3)]
    return [(x0, y0, x1, y1) for (y0, y1) in ys for (x0, x1) in xs]


def grid_rows(im, block):
    x0, y0, x1, y1 = block
    sub = im[y0:y1 + 1, x0:x1 + 1]
    g = (np.abs(sub[:, :, 0] - sub[:, :, 1]) < 14) & (np.abs(sub[:, :, 1] - sub[:, :, 2]) < 14) \
        & (sub.sum(axis=2) < 690)
    width = x1 - x0 + 1
    ys = [y for y in range(sub.shape[0]) if g[y].sum() > width * 0.5]
    cl = clusters(ys)
    if len(cl) < 6:
        fail(f'枠 {block}: 灰色の横線が足りない {cl}')
    # 1 本目は曜日の帯の下端 (帯が灰色なので太い塊になる)。残りは細い線の中央
    last = [cl[-6][-1] + y0] + [(c[0] + c[-1]) / 2 + y0 for c in cl[-5:]]
    steps = [b - a for a, b in zip(last, last[1:])]
    if max(steps) - min(steps) > 3 or not 70 < min(steps) < 80:
        fail(f'枠 {block}: マスの行が等間隔でない {last}')
    return last


def classify(px):
    flat = px.reshape(-1, 3).astype(float)
    d = ((flat[:, None, :] - REFS[None, :, :]) ** 2).sum(axis=2)
    near = d.argmin(axis=1)
    n = len(flat)
    return {k: round(float((near == i).sum()) / n, 4) for i, k in enumerate(NAMES)}, near.reshape(px.shape[:2])


def read_cell(im, x0, y0, x1, y1):
    """マス (または割れたマスの半分) の印。端の 4px は罫線なので除く。"""
    px = im[y0 + 4:y1 - 3, x0 + 4:x1 - 3]
    frac, near = classify(px)
    h = near.shape[0]
    bottom = near[int(h * 0.62):]
    lower = near[int(h * 0.5):]
    pink_i, black_i, gray_i, blue_i = NAMES.index('pink'), NAMES.index('black'), NAMES.index('gray'), NAMES.index('blue')
    # 札の外周 (内側 1〜5px) の黒: びん・缶の札の太い黒枠 (紙容器の日)
    ring = np.concatenate([near[1:5, 6:-6].ravel(), near[-5:-1, 6:-6].ravel(),
                           near[6:-6, 1:5].ravel(), near[6:-6, -5:-1].ravel()])
    return {
        'frac': frac,
        'bottom_black': round(float((bottom == black_i).sum()) / bottom.size, 4),
        'lower_gray': round(float((lower == gray_i).sum()) / lower.size, 4),
        'ring_black': round(float((ring == black_i).sum()) / ring.size, 4),
        'box': [int(x0), int(y0), int(x1), int(y1)],
    }


def split_line(im, x0, y0, x1, y1):
    """割れたマスの中ほどの横線 (灰色) の y。無ければ None。"""
    sub = im[y0:y1, x0 + 4:x1 - 4]
    g = (np.abs(sub[:, :, 0] - sub[:, :, 1]) < 14) & (sub.sum(axis=2) < 690) & (sub.sum(axis=2) > 150)
    h = y1 - y0
    cand = [y for y in range(int(h * 0.3), int(h * 0.7)) if g[y].sum() > (x1 - x0 - 8) * 0.8]
    if not cand:
        return None
    return y0 + (cand[0] + cand[-1]) // 2


def main():
    im = load_image(sys.argv[1])
    blocks = find_blocks(im)
    cal = calendar.Calendar(firstweekday=6)  # 日曜始まり
    out = []
    for (yy, mm), block in zip(MONTHS, blocks):
        x0, y0, x1, y1 = block
        rows = grid_rows(im, block)
        w = (x1 - x0) / 7
        weeks = cal.monthdayscalendar(yy, mm)
        if len(weeks) > 6 or len(weeks) < 5:
            fail(f'{yy}-{mm}: {len(weeks)} 週')
        for wi, week in enumerate(weeks):
            r = min(wi, 4)
            for ci, day in enumerate(week):
                cx0, cx1 = x0 + ci * w, x0 + (ci + 1) * w
                cy0, cy1 = rows[r], rows[r + 1]
                cx0, cx1, cy0, cy1 = int(round(cx0)), int(round(cx1)), int(round(cy0)), int(round(cy1))
                split = len(weeks) == 6 and r == 4 and weeks[5][ci] != 0
                if split:
                    sy = split_line(im, cx0, cy0, cx1, cy1)
                    if sy is None:
                        fail(f'{yy}-{mm} 第6週の列 {ci}: 割れ目の線が無い')
                    cy0, cy1 = (cy0, sy) if wi == 4 else (sy, cy1)
                cell = read_cell(im, cx0, cy0, cx1, cy1)
                if day == 0:
                    if wi == 5:
                        continue  # 第 6 週の空きは第 5 週のマスと同じ場所
                    if len(weeks) == 6 and r == 4 and weeks[4][ci] != 0:
                        continue
                    cell.update({'date': None, 'month': f'{yy}-{mm:02d}', 'row': r, 'col': ci, 'split': False})
                else:
                    cell.update({'date': f'{yy}-{mm:02d}-{day:02d}', 'row': r, 'col': ci, 'split': split})
                out.append(cell)
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
