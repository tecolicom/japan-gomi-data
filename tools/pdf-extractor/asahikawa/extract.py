# 旭川市「家庭ごみ分別収集カレンダー」(A2 年間版・A4 月別版) の月の表 → 日付ごとのマスの塗り色 (JSON)。
#
# 文字はすべてアウトライン (chars 0)。マスの塗り (rect の CMYK) が品目を表す。
#   月の表の見出し (日〜土) は灰 (0,0,0,0.1) の rect 7 個。その x が列、下の横罫線が週の行
#   月は見出しの並び (上→下、左→右) に、引数で渡した年月を当てる
# 検査:
#   - 日付のあるマスには日の数字 (曲線) があり、日付の無いマスには何も無い (月の当て方のずれを捕まえる)
#   - マスの中の塗りは、既知の色 (PALETTE) か白・黒の細片だけ。知らない色が大きく塗られていたら止まる
# 使い方: python extract.py <pdf> 2026-04,2026-05,...   → stdout に {"YYYY-MM-DD": ["Y", ...], ...}
import calendar
import json
import sys

import pdfplumber

PALETTE = {
    (0.0, 0.0, 0.9, 0.0): 'Y',       # 黄: 燃やせる
    (0.5, 0.1, 0.0, 0.0): 'B',       # 水色: 缶・びん・家庭金物・紙パック
    (0.0, 0.4, 0.0, 0.0): 'P',       # 桃: プラ製容器・ペットボトル
    (0.05, 0.2, 0.4, 0.1): 'T',      # 茶: 紙製容器・段ボール
    (0.8, 0.0, 1.0, 0.0): 'G',       # 緑: 燃やせない
    (0.0, 0.0, 0.0, 0.2): 'K',       # 灰: 乾電池・蛍光管・ガス缶・ライター
}
HEADER = (0.0, 0.0, 0.0, 0.1)


def fail(msg):
    sys.exit('extract.py: ' + msg)


def col(o):
    c = o.get('non_stroking_color')
    if isinstance(c, (list, tuple)):
        return tuple(round(x, 3) for x in c)
    return c


pdf_path, months_arg = sys.argv[1], sys.argv[2]
months = [tuple(map(int, m.split('-'))) for m in months_arg.split(',')]
pdf = pdfplumber.open(pdf_path)
if len(pdf.pages) != 1:
    fail(f'ページ数 {len(pdf.pages)}')
page = pdf.pages[0]
rects = [r for r in page.rects if r.get('fill')]
curves = page.curves
hlines = [l for l in page.lines if abs(l['top'] - l['bottom']) < 0.5] + \
         [r for r in page.rects if r['height'] < 1.0 and r['width'] > 20]

# ── 月の表の見出し: 灰の rect が 7 個横に連なる ──
hdr = sorted([r for r in rects if col(r) == HEADER and 15 < r['height'] < 40],
             key=lambda r: (round(r['top']), r['x0']))
blocks = []
cur = []
for r in hdr:
    if cur and (abs(r['top'] - cur[-1]['top']) > 0.5 or abs(r['x0'] - cur[-1]['x1']) > 0.5):
        blocks.append(cur)
        cur = []
    cur.append(r)
if cur:
    blocks.append(cur)
blocks = [b for b in blocks if len(b) == 7]
if len(blocks) != len(months):
    fail(f'月の表の見出しが {len(blocks)} 個 (月は {len(months)} 個渡された)')
blocks.sort(key=lambda b: (round(b[0]['top']), b[0]['x0']))
# 日・土の列は同じ幅で、どの平日より広くない (曜日の並びの確かめ。広い平日はパターンで違う)
for b in blocks:
    w = [r['width'] for r in b]
    if abs(w[0] - w[6]) > 0.5 or min(w[1:6]) < w[0] - 0.5 or max(w[1:6]) <= w[0] + 0.5:
        fail(f'見出しの列幅が想定外 {[round(x, 1) for x in w]}')

out = {}
for b, (year, month) in zip(blocks, months):
    xs = [r['x0'] for r in b] + [b[6]['x1']]
    top = b[0]['bottom']
    # 週の行: 見出しの下の横罫線
    ys = sorted({round(l['top'], 1) for l in hlines
                 if l['x0'] >= xs[0] - 2 and l['x1'] <= xs[7] + 2 and l['x1'] - l['x0'] > 20 and top - 1 < l['top'] < top + 400})
    # 行の高さは最初の 2 本の差。等間隔に並ぶ線だけ取る
    rows = [ys[0]]
    if abs(ys[0] - top) > 1:
        fail(f'{year}-{month}: 見出しの下に罫線が無い')
    h = None
    for y in ys[1:]:
        d = y - rows[-1]
        if d < 5:
            continue
        if h is None:
            h = d
        if abs(d - h) > 1:
            break
        rows.append(y)
    weeks = calendar.Calendar(firstweekday=6).monthdayscalendar(year, month)
    if len(rows) - 1 < len(weeks):
        fail(f'{year}-{month}: 週の行が {len(rows) - 1} (暦では {len(weeks)} 週)')
    for wi, week in enumerate(weeks):
        y0, y1 = rows[wi], rows[wi + 1]
        for ci, day in enumerate(week):
            x0, x1 = xs[ci], xs[ci + 1]
            inside = lambda o, t=0.8: o['x0'] >= x0 - t and o['x1'] <= x1 + t and o['top'] >= y0 - t and o['bottom'] <= y1 + t
            glyphs = [c for c in curves if inside(c)]
            fills = [r for r in rects if inside(r) and r['width'] > 3 and r['height'] > 3]
            keys = []
            for r in sorted(fills, key=lambda r: (r['top'], r['x0'])):
                k = PALETTE.get(col(r))
                if k is None:
                    c = col(r)
                    # 白・黒は文字や囲みの部品
                    if c in ((0.0, 0.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0), 0, 1, (0.0,), (1.0,)):
                        continue
                    if r['width'] * r['height'] > 0.15 * (x1 - x0) * (y1 - y0):
                        fail(f'{year}-{month}-{day}: 知らない色 {c} の塗り {r["width"]:.0f}x{r["height"]:.0f}')
                    continue
                pos = 'U' if r['top'] < y0 + (y1 - y0) * 0.4 else 'L'
                full = r['height'] > (y1 - y0) * 0.8
                keys.append(k + ('' if full else pos))
            if day == 0:
                # 最後の週の空きマスには「お知らせ」の文が入るので、図形の検査は最初の週だけ
                if keys or (wi == 0 and glyphs):
                    fail(f'{year}-{month}: 日付の無いマス (週 {wi + 1}, 列 {ci}) に図形 {len(glyphs)} / 塗り {keys}')
                continue
            if not glyphs:
                fail(f'{year}-{month}-{day}: 日の数字が無い (月の当て方がずれている?)')
            out[f'{year:04d}-{month:02d}-{day:02d}'] = keys
    # 暦の週の後の行 (あれば) は「お知らせ」の欄。日付は無い
json.dump(out, sys.stdout, ensure_ascii=False, indent=0, sort_keys=True)
