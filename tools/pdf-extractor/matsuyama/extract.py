# 松山市「地区別ごみカレンダー」(令和8年度) PDF 1 枚 → JSON。
#
# 使い方: python extract.py <pdf>   (python は tools/_lib/python.mjs の findPython で選ぶ)
# 出力: { title, legend: [{heading, items}], days: {date: [品目の文字]}, icons: {date: 色} }
#
# PDF は InDesign 製で、テキスト層がある (A2・1 ページ)。上 2/3 が 4 月〜翌 3 月の月の枠 4×3。
# 1 マス = 1 日で、日付 (20pt) の真下に品目の文字 (10pt。「可燃」「プラ」「休止」「第2火」など) がある。
#  - 日付の数字は白の縁取りと色の塗りで 2 回描かれている。白い方を捨てる
#  - 6 週目のある月は、5 段目のマスを斜線で割り、左上に 5 段目・右下に 6 段目の日付を 10pt で書く。
#    品目の文字は 5pt になる
#  - 品目の文字は GothicMB101Pro-DeBold。野忽那地区の 8・9・12・1 月だけ UDShinGoPr6N-DeBold
#  - 日付の後ろには品目ごとの色のアイコン (曲線) がある。文字と別の道で品目を読むために色も出す
#    (照合は verify.mjs)
# 読めない形は黙って捨てず止める。
import datetime
import json
import sys
from collections import defaultdict

import pdfplumber

W = (1.0, 1.0, 1.0)
INK = (0.135, 0.094, 0.082)   # 文字の色。アイコンではない
MON = [[4, 5, 6, 7], [8, 9, 10, 11], [12, 1, 2, 3]]
FY = 2026
LABEL_FONTS = ('GothicMB101Pro-DeBold', 'UDShinGoPr6N-DeBold')
CELL_W, CELL_H = 32.0, 37.5


def fail(msg):
    raise SystemExit(f'{sys.argv[1]}: {msg}')


def font(c):
    return c['fontname'].split('+')[-1]


def colored(c):
    return tuple(c['non_stroking_color'] or ()) != W


def chars(p, fonts, size):
    return [c for c in p.chars if font(c) in fonts and abs(c['size'] - size) < 0.2
            and c['text'].strip() and colored(c)]


def group(cs, gap, maxlen=99, space=None):
    """同じ行で x が近い文字をつなぐ。
    gap: 直前の文字の左端からの距離の上限 (日付の数字は 2 桁が重なり気味に詰めてある)。
    space: 直前の文字の右端との隙間の上限 (品目の文字。隣のマスの文字とは 6pt 以上離れる)"""
    cs = sorted(cs, key=lambda c: (round(c['top']), c['x0']))
    out = []
    for c in cs:
        o = out[-1] if out else None
        near = (c['x0'] - o['x1'] < space) if (o and space is not None) else (o and 0 < c['x0'] - o['lx0'] < gap)
        if o and abs(o['top'] - c['top']) < 1.5 and near and len(o['t']) < maxlen:
            o['t'] += c['text']
            o['x1'] = c['x1']
            o['lx0'] = c['x0']
        else:
            out.append(dict(t=c['text'], x0=c['x0'], x1=c['x1'], lx0=c['x0'], top=c['top']))
    for o in out:
        o['cx'] = (o['x0'] + o['x1']) / 2
    return out


def clusters(vals, gap):
    out = []
    for v in sorted(vals):
        if out and v - out[-1][-1] <= gap:
            out[-1].append(v)
        else:
            out.append([v])
    return out


def header(p):
    """表題 (地区名) と凡例。凡例の見出し (17pt) と中身 (9.7pt) を y の近さで結ぶ"""
    seen, cs = set(), []
    for c in p.chars:
        if c['top'] > 120 or c['x0'] > 820:
            continue
        k = (c['text'], round(c['x0']), round(c['top']))
        if k not in seen:
            seen.add(k)
            cs.append(c)
    # 表題は 42.5pt で 1 行。長い地区名 (吉木・饒・畑里・中島粟井) は 24pt の 2 行になり、行の境に「・」が無い
    tc = [c for c in cs if font(c) == 'UDShinGoPr6N-Bold' and c['size'] >= 20 and c['x0'] < 300]
    lines = clusters([c['top'] for c in tc], 3)
    title = '・'.join(''.join(c['text'] for c in sorted([c for c in tc if l[0] <= c['top'] <= l[-1]], key=lambda c: c['x0']))
                     for l in lines)
    heads = group([c for c in cs if font(c) == 'ShinGoPr6N-DeBold' and abs(c['size'] - 17) < 0.3], None, space=6)
    items = group([c for c in cs if font(c) == 'ShinGoPr6N-Medium' and abs(c['size'] - 9.7) < 0.3], None, space=12)
    legend = [dict(heading=h['t'], top=h['top'], items='') for h in sorted(heads, key=lambda h: h['top'])]
    for it in sorted(items, key=lambda i: i['top']):
        if not legend:
            fail(f'凡例の中身「{it["t"]}」に見出しが無い')
        h = min(legend, key=lambda h: abs(h['top'] - it['top']))
        h['items'] += it['t']
    return title, [dict(heading=h['heading'], items=h['items']) for h in legend]


def main(path):
    p = pdfplumber.open(path).pages[0]
    title, legend = header(p)
    big = [n for n in group(chars(p, ('GothicMB101Pro-Bold',), 20.0), 14, 2) if n['t'].isdigit()]
    small = [n for n in group(chars(p, ('GothicMB101Pro-Bold',), 10.0), 9, 2) if n['t'].isdigit()]
    labs = chars(p, LABEL_FONTS, 10.0)
    slabs = chars(p, LABEL_FONTS, 5.0)

    xc = clusters([n['cx'] for n in big], 40)
    yc = clusters([n['top'] for n in big], 60)
    if len(xc) != 4 or len(yc) != 3:
        fail(f'月の枠が 4×3 に並ばない: 横 {len(xc)} 縦 {len(yc)}')
    bx = [c[0] for c in xc]   # 各列の枠で最も左の日付 = 日曜の列 (下の暦との照合で確かめる)
    by = [c[0] for c in yc]   # 各段の枠で最も上の日付 = 1 段目

    def locate(n):
        bc = min(range(4), key=lambda i: abs(n['cx'] - bx[i] - 3 * CELL_W))
        br = min(range(3), key=lambda i: abs(n['top'] - by[i] - 2 * CELL_H))
        return br, bc, (n['cx'] - bx[bc]) / CELL_W, (n['top'] - by[br]) / CELL_H

    cell = {}
    for n in big:
        br, bc, col, row = locate(n)
        if abs(col - round(col)) > 0.25 or abs(row - round(row)) > 0.25:
            fail(f'日付 {n["t"]} がマスの格子に乗らない ({col:.2f}, {row:.2f})')
        k = (br, bc, round(row), round(col))
        if k in cell:
            fail(f'同じマスに日付が 2 つ {k}')
        cell[k] = n
    split = defaultdict(list)
    for n in small:
        br, bc, col, row = locate(n)
        if abs(row - 4.15) > 0.5:
            fail(f'小さい日付 {n["t"]} が 5 段目に無い (段 {row:.2f})')
        split[(br, bc, round(col))].append(n)   # 小さい字はマスの左上と右下に寄るが、中心から半マス以内

    days, num_of = {}, {}
    for br in range(3):
        for bc in range(4):
            m = MON[br][bc]
            y = FY if m >= 4 else FY + 1
            d = datetime.date(y, m, 1)
            off = (d.weekday() + 1) % 7   # 日曜始まり
            while d.month == m:
                row, col = divmod(off + d.day - 1, 7)
                n = cell.pop((br, bc, row, col), None)
                if n is None and row >= 4:
                    sp = sorted(split.get((br, bc, col), []), key=lambda s: s['top'])
                    if len(sp) == 2:
                        n = sp[row - 4]
                        n['split'] = True
                    elif sp:
                        fail(f'{d} の割ったマスの日付が {len(sp)} 個')
                if n is None:
                    fail(f'{d} の日付がカレンダーに無い')
                if n['t'] != str(d.day):
                    fail(f'{d} のマスの日付が「{n["t"]}」')
                n['date'] = d.isoformat()
                num_of[d.isoformat()] = n
                days[d.isoformat()] = []
                d += datetime.timedelta(1)
    if cell:
        fail(f'暦に合わない日付が残った: {[(k, v["t"]) for k, v in cell.items()]}')
    rest = [n['t'] for v in split.values() for n in v if 'date' not in n]
    if rest:
        fail(f'使われない小さい日付: {rest}')

    # 品目の文字 → その真上の日付。1 字ずつマスに振り分ける
    # (隣のマスの文字と 3pt しか離れないことがあり、字の間隔ではつなげない)
    for cs, is_small in [(labs, False), (slabs, True)]:
        got = defaultdict(list)
        for c in cs:
            cx = (c['x0'] + c['x1']) / 2
            cand = [n for n in num_of.values() if bool(n.get('split')) == is_small
                    and (3 < c['top'] - n['top'] < 14 if is_small else 8 < c['top'] - n['top'] < 35)
                    and abs(n['cx'] - cx) < (12 if is_small else CELL_W / 2)]
            if not cand:
                fail(f'品目の文字「{c["text"]}」({c["x0"]:.0f}, {c["top"]:.0f}) の上に日付が無い')
            n = min(cand, key=lambda n: abs(n['cx'] - cx))
            got[n['date']].append(c)
        for iso, cl in got.items():
            # 1 マスに 1 行。行が 2 つあれば止める
            tops = clusters([c['top'] for c in cl], 1.5)
            if len(tops) != 1:
                fail(f'{iso} の品目の文字が {len(tops)} 行')
            days[iso].append(''.join(c['text'] for c in sorted(cl, key=lambda c: c['x0'])))

    # 日付の後ろのアイコンの色 (文字と別の道。照合用)
    icons = {}
    shapes = [o for o in p.curves + p.rects
              if 9 <= o['x1'] - o['x0'] <= 34 and 9 <= o['bottom'] - o['top'] <= 34 and o.get('fill')
              and o.get('non_stroking_color') is not None and len(o['non_stroking_color']) == 3
              and tuple(round(v, 3) for v in o['non_stroking_color']) != INK]
    for iso, n in num_of.items():
        cy = n['top'] + (4 if n.get('split') else 8)
        hit = sorted({tuple(round(v, 3) for v in o['non_stroking_color']) for o in shapes
                      if o['x0'] <= n['cx'] <= o['x1'] and o['top'] <= cy <= o['bottom']
                      and (o['x1'] - o['x0']) >= (9 if n.get('split') else 18)})
        icons[iso] = ['%.3f,%.3f,%.3f' % h for h in hit]
    return dict(title=title, legend=legend, days=days, icons=icons)


if __name__ == '__main__':
    json.dump(main(sys.argv[1]), sys.stdout, ensure_ascii=False, sort_keys=True)
