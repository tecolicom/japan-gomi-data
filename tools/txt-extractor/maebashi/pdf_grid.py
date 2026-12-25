# 前橋市 PDF 版カレンダー (r8shimoNN.pdf の 1 ページ目) のマス目を読む。照合 (verify.mjs) 専用。
#
# 1 ページに 9月〜3月の 7 か月が左右 2 列に並ぶ。マスには日の数字 (16.7pt) と、その右に
# 英語の品目名 (Burnable / Plastic Packaging / Non-Burnable / Recyclable / Paper・Clothes /
# Recyclable・Paper・Clothes)、その下に日本語の品目名がテキストとして入っている。
# 富士見地区 (No.23・24) は英語がどれも Recyclable なので、下の日本語 (びん / かん / ペット) で分ける。
#
# 月の決め方: 月の英語名 (SEP〜MAR、13.5pt) と同じ列で、縦の距離がいちばん近いものに当てる。
# 当て方の誤りは、同じ x の列の日がすべて同じ曜日になることで検査する (違えば止まる)。
#
# 出力 (JSON): {"cells": [{"month": 10, "day": 6, "en": "Burnable", "ja": "可燃"}, ...],
#               "towns": "表題の右の町名の欄の文字列"}
# 使い方: python pdf_grid.py <pdf>
import json
import re
import sys
import datetime

import pdfplumber

MONTHS = {'SEP': (2026, 9), 'OCT': (2026, 10), 'NOV': (2026, 11), 'DEC': (2026, 12),
          'JAN': (2027, 1), 'FEB': (2027, 2), 'MAR': (2027, 3)}
EN = ['Burnable', 'Plastic', 'Non-Burnable', 'Recyclable', 'Paper・Clothes', 'Recyclable・Paper・Clothes']


def fail(msg):
    raise SystemExit(f'pdf_grid.py: {msg}')


def main(path):
    page = pdfplumber.open(path).pages[0]
    words = page.extract_words(x_tolerance=1.5, extra_attrs=['size'])
    mid = page.width / 2
    half = lambda w: 0 if w['x0'] < mid else 1  # noqa: E731

    labels = [w for w in words if w['text'] in MONTHS and abs(w['size'] - 13.5) < 0.5]
    if sorted(w['text'] for w in labels) != sorted(MONTHS):
        fail(f'{path}: 月の英語名が {[w["text"] for w in labels]}')
    days = [w for w in words if re.fullmatch(r'\d{1,2}', w['text']) and abs(w['size'] - 16.7) < 0.3]
    # 1 月 24 日 (日) と 31 日 (日) は斜線で区切った 1 マスに小さく (13.5pt) 入る
    small = [w for w in words if w['text'] in ('24', '31') and abs(w['size'] - 13.5) < 0.3]
    if len(small) != 2:
        fail(f'{path}: 1 月 24/31 の斜線のマスが読めない ({[w["text"] for w in small]})')
    days += small

    # 品目名の字は日の数字より小さい (英語 8pt 前後、日本語 13.5pt)。各語を「左にあるいちばん近い日の数字」に当てる。
    #   英語: 日の数字と同じ行 (top の差 4pt 以内) で、数字の右 70pt 以内
    #   日本語: 英語の下 (数字の top から 8〜26pt 下) で、数字の右端より右
    # 語の側から当てるので、隣のマスの数字に取られることがない (日曜の数字の右に月曜の品目名が来る)
    small_words = [w for w in words if w['size'] < 14 and not re.fullmatch(r'\d{1,2}', w['text']) and w['text'] not in MONTHS]
    owner = {}
    big = [d for d in days if d not in small]  # 1 月 24/31 の斜線のマスは日曜で品目が無い
    for w in small_words:
        cand = [d for d in big if half(d) == half(w) and d['x1'] - 5 < w['x0'] < d['x1'] + 70
                and (abs(w['top'] - d['top']) < 4 or 8 < w['top'] - d['top'] < 26)]
        if cand:
            d = max(cand, key=lambda d: d['x1'])
            kind = 'en' if abs(w['top'] - d['top']) < 4 else 'ja'
            owner.setdefault((id(d), kind), []).append(w)

    def label_of(d, kind):
        ws = sorted(owner.get((id(d), kind), []), key=lambda w: (round(w['top']), w['x0']))
        return (' ' if kind == 'en' else '').join(w['text'] for w in ws)

    cells = []
    columns = {}  # (half, round(x0/8)) -> set(weekday)
    seen = set()
    for d in days:
        cand = [m for m in labels if half(m) == half(d)]
        m = min(cand, key=lambda m: abs((m['top'] + m['bottom']) / 2 - (d['top'] + d['bottom']) / 2))
        y, mo = MONTHS[m['text']]
        day = int(d['text'])
        try:
            date = datetime.date(y, mo, day)
        except ValueError:
            fail(f'{path}: {mo}月に {day} 日は無い (x={d["x0"]:.0f}, top={d["top"]:.0f})')
        if (mo, day) in seen:
            fail(f'{path}: {mo}/{day} が 2 回出る')
        seen.add((mo, day))
        en, ja = label_of(d, 'en'), label_of(d, 'ja')
        # 英語の無いマスの日本語は品目名ではない (見出しの「月 MON」が下の行に掛かる)。品目名なら止まる
        if not en and ja:
            if any(k in ja for k in ('可燃', 'プラ', '不燃', '資源', '紙', 'びん', 'かん', 'ペット')):
                fail(f'{path}: {mo}/{day} に日本語の品目名 "{ja}" だけがある')
            ja = ''
        if en and not any(en.startswith(e) for e in EN):
            fail(f'{path}: {mo}/{day} の品目名 "{en}" を知らない')
        # 1 月の 24/31 のように 1 マスに 2 日入る斜線のマスは、x がずれるので列の検査から外す
        split = d in small
        if not split:
            columns.setdefault((half(d), round(d['x0'] / 10)), set()).add(date.weekday())
        cells.append({'month': mo, 'day': day, 'en': en, 'ja': ja})

    for k, wd in columns.items():
        if len(wd) != 1:
            fail(f'{path}: x={k[1] * 10} の列に曜日が {sorted(wd)} と混ざる (月の当て方の誤り)')
    want = sum((datetime.date(y + (m == 12), m % 12 + 1, 1) - datetime.date(y, m, 1)).days for y, m in MONTHS.values())
    if len(cells) != want:
        fail(f'{path}: 日のマスが {len(cells)} (9月〜3月で {want} のはず)')

    # 表題の右の町名の欄 (地区名の帯とその右の町名)。上端 10〜115pt、x は 440〜590pt の範囲 (照合 C で使う)
    towns = ''.join(w['text'] for w in sorted(
        [w for w in words if 10 < w['top'] < 115 and 440 < w['x0'] < 590],
        key=lambda w: (round(w['top']), w['x0'])))
    print(json.dumps({'cells': cells, 'towns': towns}, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1])
