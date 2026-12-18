#!/usr/bin/env python3
"""高岡市「ごみの収集カレンダー」(2026年4月〜2027年3月) の表を読む。

PDF は 2 本 (燃やせるごみが月・木曜日の地区向け / 火・金曜日の地区向け)。どちらも A4 縦 1 ページで、
上に燃やせるごみの表 (月 × 9 回分の日)、その下に燃やせないごみの表 (月 × 10 欄、1 欄に日が 2 つ) がある。
燃やせないごみの表は 2 本で同じ。文字はすべてアウトライン化されていて (pdfplumber の chars は 12 字だけで、
表の文字は 1 つも無い)、日の数字は曲線 (curves) になっている。

読み方 (中津川市の extract.py と同じ):
  1. 表の範囲にある小さな曲線を、重なりでまとめて 1 字 (glyph) にする。高さ 8pt 未満のもの (区切りの点) は捨てる
  2. ページを 600dpi で描画し、字の外接矩形を 12×16 に縮めたものを digits.json の見本と比べる
  3. 最も近い見本の数字を採る。距離が遠い字・2 番目に近い別の数字との差が小さい字は throw する
  4. 字を行 (上端が 3pt 以内) に分け、行の中で左隣の字との間が 8pt を超えたら別の日にする
  5. 収集しない回は日の代わりに「−」(細長い矩形) が書いてある。これも日の並びに「-」として入れる

出力 (stdout, JSON):
  {"burnable": [12 行 (4月〜3月) の ["2", "6", "-", ...]],
   "non_burnable": [12 行の [10 欄の ["6", "20"]]]}
日付への変換と曜日の検算は build.mjs がする。
使い方: python extract.py <PDF>
"""
import json
import os
import sys

import numpy as np
import pdfplumber

HERE = os.path.dirname(os.path.abspath(__file__))
DPI = 600
# 表の範囲 (pt)。ページは 842 × 1190
BURN = dict(x0=452, x1=740, y0=165, y1=405)
# 燃やせないごみの表は月の見出しの列 (x 40〜64 と 394〜418) を挟んで左右 2 つ。欄の境目は罫線から。
# 火・金版は表全体が 1〜3pt ずれている (1 月の「−」が x 84.7 から始まる) ので、左端は余裕をとる
NB_EDGES = [75, 140, 205, 265, 325, 388, 432, 492, 555, 615, 677, 740]
NB = dict(y0=500, y1=705)
MAX_DIST = 0.10    # 見本との平均絶対差の上限
MIN_MARGIN = 0.02  # 別の数字の見本との差の下限
SPLIT_GAP = 8.0    # 同じ日の字どうしの隙間は 4pt 以下、別の日とは 15pt 以上離れている


def glyphs(page, x0, x1, y0, y1):
    cs = [c for c in page.curves
          if x0 < c['x0'] and c['x1'] < x1 and y0 < c['top'] and c['bottom'] < y1
          and c['x1'] - c['x0'] < 12 and c['bottom'] - c['top'] < 12]
    par = list(range(len(cs)))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i
    for i, a in enumerate(cs):
        for j in range(i + 1, len(cs)):
            c = cs[j]
            if (a['x0'] - 0.2 <= c['x1'] and c['x0'] - 0.2 <= a['x1']
                    and a['top'] - 0.2 <= c['bottom'] and c['top'] - 0.2 <= a['bottom']):
                par[find(i)] = find(j)
    groups = {}
    for i, c in enumerate(cs):
        groups.setdefault(find(i), []).append(c)
    out = []
    for lst in groups.values():
        g = dict(x0=min(c['x0'] for c in lst), x1=max(c['x1'] for c in lst),
                 top=min(c['top'] for c in lst), bottom=max(c['bottom'] for c in lst))
        if g['bottom'] - g['top'] >= 8:
            out.append(g)
    return out


def dashes(page, x0, x1, y0, y1):
    """収集しない回の「−」。幅 10〜12pt・高さ 2pt 未満の矩形"""
    return [dict(x0=r['x0'], x1=r['x1'], top=r['top'] - 4, bottom=r['bottom'] + 4, dash=True)
            for r in page.rects
            if x0 < r['x0'] and r['x1'] < x1 and y0 < r['top'] and r['bottom'] < y1
            and 9.5 < r['x1'] - r['x0'] < 12.5 and r['bottom'] - r['top'] < 2]


def classify(g, templates):
    ds = []
    for t in templates:
        d = float(np.abs(np.asarray(t['vec']) - g['vec']).mean())
        if abs(t['w'] - g['w']) >= 1.2:
            d += 1  # 幅の違う字 (1 と他の数字) は比べない
        ds.append((d, t['digit']))
    ds.sort()
    d1, digit = ds[0]
    d2 = next(d for d, dg in ds if dg != digit)
    return digit, d1, d2 - d1


def read_digits(page, im, gs, templates, label):
    s = DPI / 72
    for g in gs:
        box = (int(g['x0'] * s) - 1, int(g['top'] * s) - 1, int(g['x1'] * s) + 2, int(g['bottom'] * s) + 2)
        a = np.asarray(im.crop(box).resize((12, 16)), dtype=float)
        g['vec'] = 1 - a.flatten() / 255
        g['w'] = g['x1'] - g['x0']
        g['digit'], d, margin = classify(g, templates)
        if d > MAX_DIST or margin < MIN_MARGIN:
            raise SystemExit(f'{label}: 数字と判定できない字 x={g["x0"]:.1f} top={g["top"]:.1f} '
                             f'(距離 {d:.3f} / 差 {margin:.3f})')


def rows_of(items):
    """上端が 3pt 以内の字を 1 行にまとめ、行の中で隙間 8pt 超で日を分ける"""
    items = sorted(items, key=lambda g: ((g['top'] + g['bottom']) / 2, g['x0']))
    rows = []
    for g in items:
        mid = (g['top'] + g['bottom']) / 2
        if rows and abs(rows[-1]['mid'] - mid) < 3:
            rows[-1]['items'].append(g)
        else:
            rows.append(dict(mid=mid, items=[g]))
    out = []
    for r in rows:
        toks = []
        prev = None
        for g in sorted(r['items'], key=lambda g: g['x0']):
            t = '-' if g.get('dash') else str(g['digit'])
            if prev is None or g['x0'] - prev['x1'] > SPLIT_GAP or g.get('dash') or prev.get('dash'):
                toks.append(dict(x0=g['x0'], x1=g['x1'], text=t))
            else:
                toks[-1]['text'] += t
                toks[-1]['x1'] = g['x1']
            prev = g
        out.append(dict(mid=round(r['mid'], 1), toks=toks))
    return out


def read(path):
    page = pdfplumber.open(path).pages[0]
    im = page.to_image(resolution=DPI).original.convert('L')
    templates = json.load(open(os.path.join(HERE, 'digits.json')))['templates']
    label = os.path.basename(path)

    b = BURN
    gs = glyphs(page, b['x0'], b['x1'], b['y0'], b['y1'])
    read_digits(page, im, gs, templates, label + ' 燃やせるごみ')
    burn = rows_of(gs + dashes(page, b['x0'], b['x1'], b['y0'], b['y1']))
    if len(burn) != 12:
        raise SystemExit(f'{label}: 燃やせるごみの行が {len(burn)} (12 のはず)')

    gs = glyphs(page, NB_EDGES[0], NB_EDGES[-1], NB['y0'], NB['y1'])
    gs = [g for g in gs if not (388 < g['x0'] < 432)]  # 月の見出し
    read_digits(page, im, gs, templates, label + ' 燃やせないごみ')
    nb = rows_of(gs + dashes(page, NB_EDGES[0], NB_EDGES[-1], NB['y0'], NB['y1']))
    if len(nb) != 12:
        raise SystemExit(f'{label}: 燃やせないごみの行が {len(nb)} (12 のはず)')
    cols = [(NB_EDGES[i], NB_EDGES[i + 1]) for i in range(len(NB_EDGES) - 1) if i != 5]
    nb_out = []
    for r in nb:
        cells = [[] for _ in cols]
        for t in r['toks']:
            xc = (t['x0'] + t['x1']) / 2
            k = [i for i, (a, z) in enumerate(cols) if a < xc < z]
            if len(k) != 1:
                raise SystemExit(f'{label}: 燃やせないごみの欄に乗らない日 x={xc:.1f} mid={r["mid"]}')
            cells[k[0]].append(t['text'])
        for i, c in enumerate(cells):
            if len(c) != 2:
                raise SystemExit(f'{label}: 燃やせないごみ mid={r["mid"]} 欄 {i} の日が {c} (2 つのはず)')
        nb_out.append(cells)
    return dict(burnable=[[t['text'] for t in r['toks']] for r in burn], non_burnable=nb_out)


if __name__ == '__main__':
    print(json.dumps(read(sys.argv[1]), ensure_ascii=False))
