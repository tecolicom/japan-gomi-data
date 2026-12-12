#!/usr/bin/env python3
"""中津川市 ごみ収集カレンダー (令和8年度、中津地区・恵北地区) の表を読む。

PDF は 1 ページの年間表で、地区の行 × 月 (4月〜3月) のマスに収集日の「日」だけが書いてある。
文字はすべてアウトライン化されていて (pdfplumber の chars が 0)、日の数字も曲線 (curves) になっている。

読み方:
  1. 表の範囲にある小さな曲線を、重なりでまとめて 1 字 (glyph) にする
  2. ページを 600dpi で描画し、字の外接矩形を 12×16 に縮めたものを、digits.json の見本と比べる。
     見本は 2026-12-12 に両 PDF の字を形でまとめ、まとまりごとに画像を目で見て 0〜9 を付けたもの
  3. 最も近い見本の数字を採る。距離が遠い字・2 番目に近い別の数字との差が小さい字は throw する
  4. 字を行 (上端が 3pt 以内) と列 (月のマスの中心 ±7pt) に割り付け、同じマスの字を左から連結する

出力: {"rows": [{"top": y, "cells": [12 個の日 or null]}]} を stdout へ。
行と地区・品目の対応は build.mjs (sources.mjs の LAYOUT) が持つ。
使い方: python extract.py <PDF> <nakatsu|keihoku>
"""
import json
import os
import sys

import numpy as np
import pdfplumber

HERE = os.path.dirname(os.path.abspath(__file__))
DPI = 600
# 表の範囲 (pt) と月のマスの中心。4月の列の中心から 28.45pt おきに 12 列
LAYOUT = {
    'nakatsu': dict(x0=355, x1=705, y0=55, y1=352, col0=373.6, step=28.45),
    'keihoku': dict(x0=380, x1=725, y0=55, y1=338, col0=396.3, step=28.45),
}
MAX_DIST = 0.10    # 見本との平均絶対差の上限
MIN_MARGIN = 0.02  # 別の数字の見本との差の下限


def glyphs(page, b):
    cs = [c for c in page.curves
          if b['x0'] < c['x0'] < b['x1'] and b['y0'] < c['top'] < b['y1']
          and c['x1'] - c['x0'] < 9 and c['bottom'] - c['top'] < 9]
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
        out.append(dict(x0=min(c['x0'] for c in lst), x1=max(c['x1'] for c in lst),
                        top=min(c['top'] for c in lst), bottom=max(c['bottom'] for c in lst)))
    return out


def vectors(page, gs):
    im = page.to_image(resolution=DPI).original.convert('L')
    s = DPI / 72
    for g in gs:
        box = (int(g['x0'] * s) - 1, int(g['top'] * s) - 1, int(g['x1'] * s) + 2, int(g['bottom'] * s) + 2)
        a = np.asarray(im.crop(box).resize((12, 16)), dtype=float)
        g['vec'] = 1 - a.flatten() / 255
        g['w'] = g['x1'] - g['x0']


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


def read(path, which):
    b = LAYOUT[which]
    page = pdfplumber.open(path).pages[0]
    gs = glyphs(page, b)
    vectors(page, gs)
    templates = json.load(open(os.path.join(HERE, 'digits.json')))['templates']
    for g in gs:
        g['digit'], d, margin = classify(g, templates)
        if d > MAX_DIST or margin < MIN_MARGIN:
            raise SystemExit(f'{which}: 数字と判定できない字 x={g["x0"]:.1f} top={g["top"]:.1f} '
                             f'(距離 {d:.3f} / 差 {margin:.3f})')
    gs.sort(key=lambda g: (g['top'], g['x0']))
    rows = []
    for g in gs:
        if rows and abs(rows[-1][0]['top'] - g['top']) < 3:
            rows[-1].append(g)
        else:
            rows.append([g])
    out = []
    for r in rows:
        cells = [''] * 12
        for g in sorted(r, key=lambda g: g['x0']):
            xc = (g['x0'] + g['x1']) / 2
            col = round((xc - b['col0']) / b['step'])
            # 2 桁の字は列の中心から左右に 3pt ほどずれる
            if not 0 <= col < 12 or abs(xc - (b['col0'] + col * b['step'])) > 7:
                raise SystemExit(f'{which}: 月の列に乗らない字 x={xc:.1f} top={g["top"]:.1f}')
            cells[col] += str(g['digit'])
        out.append(dict(top=round(r[0]['top'], 1), cells=[int(c) if c else None for c in cells]))
    return out


if __name__ == '__main__':
    print(json.dumps({'rows': read(sys.argv[1], sys.argv[2])}, ensure_ascii=False))
