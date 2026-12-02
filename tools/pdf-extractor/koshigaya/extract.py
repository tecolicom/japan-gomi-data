#!/usr/bin/env python3
"""越谷市 地区別ごみ収集カレンダー PDF の色ベース抽出 (ベクタ矩形版)。

PDF は InDesign 製で、カレンダー部分の日番号も品目名もアウトライン化されていて読めない。
ただし品目ごとのセルの塗りが **ベクタの塗り矩形** として残っている。ピクセルを見る必要はなく、
pdfplumber の rects から塗り色と位置をそのまま取れる。

グリッドの構造 (全 10 地区 × 12 か月で実測、レイアウトは地区間で同一):

    列   x0 = 29.5 (日, 幅 63) / 92.5 / 212.4 / 332.3 / 452.1 / 572.0 / 691.9 (月〜土, 幅 120)
    行   高さ 71。5 週の月は上端 ~96.7、6 週の月はグリッド全体が上にずれる
    枠   線だけの矩形 (stroke のみ) がセル枠。全セルに枠があるとは限らない
    塗り 枠と同じ位置・寸法の塗り矩形 (fill のみ) が品目のセル。色 = 品目の組 (凡例 3 ページ)

行は「高さ 71 のセル枠の上端」をページごとに集めて決め、その行数が暦の週数と一致することを
検査する。月番号は読めないので、ページ順 (4〜15 ページ = 2026年4月〜2027年3月) と、
ページに残っている「(2026年)」等の西暦の文字で年を確かめる。

色は凡例どおり品目の **組** を表す (灰 = 燃えないごみ + 古紙類、緑 = びん + 古着類 + 白色トレイ +
危険ごみ)。組の分解は build.mjs が行う。未知の色・暦に無い日 (空白マス) の塗り・
どのセルにも合わない塗りは落とす。

出力: {"district": N, "items": {組名: [YYYY-MM-DD, ...]}} の JSON を stdout へ。
使い方: python extract.py <PDF> <地区番号>
"""
import calendar
import json
import sys

import pdfplumber

calendar.setfirstweekday(calendar.SUNDAY)

# PDF ページ (0 起点) → (年, 月)。sources.mjs の MONTH_PAGES と同じ対応
MONTH_PAGES = [(3 + i, 2026 if i < 9 else 2027, (3 + i) % 12 + 1) for i in range(12)]

# 塗り色 (pdfplumber の non_stroking_color, RGB 0〜1) → 品目の組。凡例 (3 ページ) と照合済み
GROUPS = {
    (0.98, 0.85, 0.78): '燃えるごみ',
    (0.9, 0.9, 0.9): '燃えないごみ・古紙類',
    (0.86, 0.82, 0.9): 'ペットボトル',
    (0.84, 0.92, 0.84): 'びん・古着類・白色トレイ・危険ごみ',
    (1.0, 0.99, 0.86): '缶',
}

COL_X = [29.5, 92.5, 212.4, 332.3, 452.1, 572.0, 691.9]  # 日〜土
ROW_H = 71.0
TOL = 1.5


def color_key(r):
    c = r.get('non_stroking_color')
    if not c or len(c) != 3:
        return None
    return tuple(round(v, 2) for v in c)


def col_of(x0):
    for i, x in enumerate(COL_X):
        if abs(x0 - x) <= TOL:
            return i
    return None


def extract_page(page, year, month):
    text = page.extract_text() or ''
    if f'{year}年' not in text:
        raise SystemExit(f'p{page.page_number}: 「{year}年」の文字が無い (ページ順が想定と違う?)')

    weeks = calendar.monthcalendar(year, month)

    # 行 = 高さ 71 のセル枠 (stroke のみ) の上端
    frames = [r for r in page.rects
              if r.get('stroke') and not r.get('fill')
              and abs(r['height'] - ROW_H) <= TOL and col_of(r['x0']) is not None]
    tops = []
    for t in sorted(r['top'] for r in frames):
        if not tops or t - tops[-1] > TOL:
            tops.append(t)
    # 5 週の月でも 6 行で組んで最終行を広告に使うことがある (2026年10月)。
    # 週は上の行から当てる。余った行に品目色があれば下の day 判定で落ちる。
    # 1 行ずれて当てると、塗られたマスが暦の空白に当たって下の day 判定で落ちる
    # (2026-10 をわざと 1 行ずらして確認済み)。空白に当たらなくても燃えるごみの曜日が
    # 崩れるので、build の規則照合 (年末年始以外の食い違いは throw) で止まる
    if len(tops) < len(weeks):
        raise SystemExit(f'p{page.page_number} {year}-{month:02d}: 行 {len(tops)} < 暦の週数 {len(weeks)}')
    for a, b in zip(tops, tops[1:]):
        if abs((b - a) - ROW_H) > TOL:
            raise SystemExit(f'p{page.page_number}: 行間隔 {b - a:.1f} が {ROW_H} でない')

    grid_bottom = tops[-1] + ROW_H
    out = []
    for r in page.rects:
        if not r.get('fill') or r.get('stroke'):
            continue
        # グリッドの外 (見出し・凡例・広告) は対象外
        if r['bottom'] <= tops[0] + TOL or r['top'] >= grid_bottom - TOL:
            continue
        c = col_of(r['x0'])
        row = next((i for i, t in enumerate(tops) if abs(r['top'] - t) <= TOL), None)
        col_w = 63.0 if c == 0 else 119.9
        is_cell = (c is not None and row is not None
                   and abs(r['height'] - ROW_H) <= TOL and abs(r['width'] - col_w) <= TOL)
        key = color_key(r)
        if not is_cell:
            # グリッド内にあるがセルに合わない塗り。品目色なら見逃しになるので落とす
            if key in GROUPS:
                raise SystemExit(f'p{page.page_number}: 品目色 {key} の塗りがセルに合わない '
                                 f'(x0={r["x0"]:.1f} top={r["top"]:.1f} {r["width"]:.0f}x{r["height"]:.0f})')
            continue
        if key not in GROUPS:
            raise SystemExit(f'p{page.page_number}: セルに未知の塗り色 {key} (行{row} 列{c})')
        day = weeks[row][c] if row < len(weeks) else 0
        if day == 0:
            raise SystemExit(f'p{page.page_number}: 暦に無いマス (行{row} 列{c}) が塗られている')
        out.append((GROUPS[key], f'{year}-{month:02d}-{day:02d}'))
    return out


def main():
    path, district = sys.argv[1], int(sys.argv[2])
    items = {}
    with pdfplumber.open(path) as pdf:
        if len(pdf.pages) != 24:
            raise SystemExit(f'{path}: ページ数 {len(pdf.pages)} (想定 24)')
        for idx, year, month in MONTH_PAGES:
            for group, iso in extract_page(pdf.pages[idx], year, month):
                days = items.setdefault(group, [])
                if iso in days:
                    raise SystemExit(f'{iso}: {group} が二重に塗られている')
                days.append(iso)
    for days in items.values():
        days.sort()
    json.dump({'district': district, 'items': items}, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
