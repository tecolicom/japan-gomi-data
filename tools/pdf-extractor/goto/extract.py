#!/usr/bin/env python3
"""五島市 ごみカレンダー (令和8年度、地区別 PDF 1 本) のマスを読む。

PDF は A3 横 2 ページ (表 4〜9月、裏 10〜3月)。1 ページに 6 か月の月表示があり、
マス (日) ごとに次の 2 つで収集品目を表している:
  - 品目名の文字 (7.5pt。マスの上の帯と下の帯に 1 つずつ置ける)
  - マスの塗り (rect の塗り色。上下 2 品目のときは上下に分けた 2 枚)
文字はテキスト層にある。半泊地区の PDF だけ同じ文字・矩形が 2 回描かれている (dedupe する)。

読み方:
  1. 曜日見出しの「日」(9pt) の位置から月表示 6 つの原点を決め、同じ行の「月」〜「土」で列を決める
  2. 月の数字 (78.9pt) を、左に置かれた月表示へ割り付ける
  3. 日の数字 (24.5pt) を列と行に割り付ける。「24/31」のように 2 日を 1 マスに入れたものは両方の日にする
  4. マスの範囲 (列の見出しの x-8〜x+37、日の数字の上端の -15〜+28) にある品目名の文字と塗りを集める

検査 (合わなければ throw):
  - 日の数字の曜日が列の曜日と一致する (年は 4〜12月が 2026、1〜3月が 2027)
  - 12 か月の全日がちょうど 1 回ずつ出る
  - 2 日を入れたマスに品目が無い

出力 (stdout): {"title": 地区名, "days": {"YYYY-MM-DD": {"labels": [...], "fills": [[c,m,y,k], ...]}}}
品目名 → 語彙、塗り色 → 区分の対応と、両者の突き合わせは build.mjs が持つ。
使い方: python extract.py <PDF>
"""
import calendar
import json
import re
import sys

import pdfplumber

HDR = ['日', '月', '火', '水', '木', '金', '土']
WHITE = (0.0, 0.0, 0.0, 0.0)


def year_of(month):
    return 2026 if month >= 4 else 2027


def color(r):
    c = r.get('non_stroking_color')
    if not isinstance(c, (list, tuple)) or len(c) != 4:
        return None
    return tuple(round(float(v), 2) for v in c)


def read_page(page, out):
    page = page.dedupe_chars()
    words = page.extract_words(extra_attrs=['size'])
    heads = [w for w in words if 8.5 < w['size'] < 9.5 and w['text'] in HDR]
    origins = [w for w in heads if w['text'] == '日']
    months = [w for w in words if w['size'] > 70 and re.fullmatch(r'\d{1,2}', w['text'])]
    nums = [w for w in words if 24 < w['size'] < 25]
    labels = [w for w in words if 7 < w['size'] < 8 and w['top'] < 620]
    if len(origins) != 6 or len(months) != 6:
        raise SystemExit(f'p{page.page_number}: 月表示が {len(origins)} 個 / 月の数字が {len(months)} 個 (6 のはず)')

    # 塗り: 同じ位置に重ねて描かれたものは後から描いた方が見える
    fills = {}
    for r in page.rects:
        c = color(r)
        if c is None or not r.get('fill') or r['width'] > 60 or r['width'] < 10:
            continue
        fills[(round(r['x0']), round(r['top']), round(r['width']), round(r['height']))] = (r, c)

    used_labels = set()
    for o in origins:
        row = [w for w in heads if abs(w['top'] - o['top']) < 2 and o['x0'] - 1 <= w['x0'] < o['x0'] + 300]
        cols = {}
        for w in row:
            cols.setdefault(w['text'], w)
        if sorted(cols) != sorted(HDR):
            raise SystemExit(f'p{page.page_number}: 曜日見出しが揃わない {sorted(cols)}')
        colx = [cols[h]['x0'] for h in HDR]
        # 月の数字は月表示の左 (x が「日」より左で最も近いもの)、上下は同じ帯
        cand = [m for m in months if m['x1'] < o['x0'] and 0 < m['top'] - o['top'] < 60]
        if len(cand) == 0:
            raise SystemExit(f'p{page.page_number}: 月表示 ({o["x0"]:.0f},{o["top"]:.0f}) の月が無い')
        mw = max(cand, key=lambda m: m['x1'])
        month = int(mw['text'])
        year = year_of(month)
        x0, x1 = colx[0] - 8, colx[6] + 37
        block_nums = [w for w in nums if x0 <= w['x0'] < x1 and 0 < w['top'] - o['top'] < 230]
        seen = set()
        for n in block_nums:
            col = min(range(7), key=lambda k: abs((n['x0'] + n['x1']) / 2 - (colx[k] + 14.5)))
            cx0, cx1 = colx[col] - 8, colx[col] + 37
            cy0, cy1 = n['top'] - 15, n['top'] + 28
            days = [int(d) for d in n['text'].split('/')]
            for d in days:
                if not (1 <= d <= calendar.monthrange(year, month)[1]):
                    raise SystemExit(f'{year}-{month}: {d} 日は無い')
                wd = (calendar.weekday(year, month, d) + 1) % 7  # 日=0
                if wd != col:
                    raise SystemExit(f'{year}-{month}-{d}: 曜日が列 ({HDR[col]}) と合わない')
            ls = [w for w in labels if cx0 <= (w['x0'] + w['x1']) / 2 < cx1 and cy0 <= w['top'] < cy1]
            fs = [c for (r, c) in fills.values()
                  if cx0 <= (r['x0'] + r['x1']) / 2 < cx1 and cy0 <= (r['top'] + r['bottom']) / 2 < cy1]
            for w in ls:
                used_labels.add(id(w))
            ls = [w['text'] for w in sorted(ls, key=lambda w: w['top'])]
            fs = [c for c in fs if c != WHITE]
            if len(days) > 1 and (ls or fs):
                raise SystemExit(f'{year}-{month}-{n["text"]}: 2 日を入れたマスに品目がある')
            for d in days:
                key = f'{year}-{month:02d}-{d:02d}'
                if key in out or key in seen:
                    raise SystemExit(f'{key} が 2 回出る')
                seen.add(key)
                out[key] = {'labels': ls, 'fills': [list(c) for c in fs]}
        if len(seen) != calendar.monthrange(year, month)[1]:
            raise SystemExit(f'{year}-{month}: 日が {len(seen)} 個しか読めない')
    stray = [w['text'] for w in labels if id(w) not in used_labels]
    if stray:
        raise SystemExit(f'p{page.page_number}: どのマスにも入らない品目名 {stray}')


def main():
    pdf = pdfplumber.open(sys.argv[1])
    if len(pdf.pages) != 2:
        raise SystemExit(f'ページ数 {len(pdf.pages)} (2 のはず)')
    first = pdf.pages[0].dedupe_chars().extract_text().split('\n')[0]
    m = re.match(r'●\s*(\S+?地区(?:（[^）]+）)?)\s*●', first)
    if not m:
        raise SystemExit(f'1 行目に地区名が無い: {first}')
    out = {}
    for p in pdf.pages:
        read_page(p, out)
    if len(out) != 365:
        raise SystemExit(f'日が {len(out)} (365 のはず)')
    json.dump({'title': m.group(1), 'days': dict(sorted(out.items()))}, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
