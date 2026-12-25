"""朝日町 (富山県) 「令和8年度 家庭ごみ・資源物 収集カレンダー」PDF から、文字と座標を読み出す。

判断はしない (build.mjs がする)。ここでするのは、文字を月のブロックとマスに振り分けることだけ。
PDF ごとに次を JSON で出す:
  title    左上の地区名の枠の文字 (行ごと)
  boxes    上の 4 つの枠 (燃やせるごみ / ビニ・プラ / 金属・粗大 / 資源物) の文字。枠ごとに行の順につなぐ
  months   12 か月のブロック (紙面の左上から行ごと)。各ブロック:
             head    見出しの行 (「５月」「12月」など)
             cols    曜日の行の文字 (日〜土) と x
             day_rows 日付の数字の行。行ごとに左から並べた語 (「24/31」も 1 語) と目安の x
             cells   品目ラベルのあるマス (行 r × 列 c) と、マスの中のラベルの行 (上から)
             notes   ブロック内の赤い注記の行 (9pt)
             dup_label_chars  同じ位置に重ねて刷られた品目ラベルの文字の数 (1 つにまとめた)
             stray   どのマスにも入らなかったラベルの文字 (0 であるべき)
             label_sizes  ラベルの字の大きさ (pt) の一覧
             other   見出し・曜日・日付・ラベル・注記のどれでもない字 (英語の月名「【May】」だけのはず)
  fills    マスの塗り (rect・curve の fill 色と座標と頂点。描いた順)。verify が文字と別の道で品目を読むのに使う
使い方: python extract.py PDF...
"""
import json
from pdfminer.layout import LTCurve, LTFigure
import sys

import pdfplumber

DAY_FONT = 'ShinMGoPr6-Medium'
LABEL_FONT = 'SeuratProN-DB'
LABEL_MAX = 7.0   # 品目ラベルは 5.79〜6.5pt (殿町 5 月の「ビニ・プラ」2 マスだけ 5.79pt)。大きさで絞らず、ブロック内のこの書体の小さい字を全部取る
COL_W = 34.0      # マスの横幅 (曜日の文字の左端の間隔)
ROW_UP = 4.0      # 数字の上端よりこれだけ上からマス
ROW_H = 28.0      # 行の間隔は 28.4pt。マスの縦の範囲


def base(c):
    return c['fontname'].split('+', 1)[-1]


def sz(c):
    return round(c['size'], 1)


def join_line(cs):
    return ''.join(c['text'] for c in sorted(cs, key=lambda c: c['x0']))


def group_lines(cs, tol=1.5):
    out = []
    for c in sorted(cs, key=lambda c: c['top']):
        if out and abs(out[-1][0]['top'] - c['top']) < tol:
            out[-1].append(c)
        else:
            out.append([c])
    return out


def r2(v):
    return round(v, 2)


def read(path):
    page = pdfplumber.open(path).pages[0]
    chars = page.chars
    heads = [c for c in chars if c['text'] == '月' and sz(c) == 18.0 and 200 < c['top'] < 1000]
    months = []
    for h in sorted(heads, key=lambda h: (round(h['top']), h['x0'])):
        # 見出しの行 (「４月」「12月」) の左端から、横 258pt × 縦 192pt をそのブロックとする (ブロックは 260pt 間隔)
        hl = [c for c in chars if abs(c['top'] - h['top']) < 3 and h['x0'] - 40 < c['x0'] <= h['x0']]
        bx0, btop = min(c['x0'] for c in hl) - 12, h['top'] - 10
        bx1, bbot = bx0 + 258, btop + 192
        inb = lambda c: bx0 <= c['x0'] < bx1 and btop <= c['top'] < bbot
        head = join_line(hl)
        cols = sorted([c for c in chars if inb(c) and base(c) == 'SeuratProN-EB' and sz(c) == 12.0 and c['text'] in '日月火水木金土'],
                      key=lambda c: c['x0'])
        lefts = [c['x0'] for c in cols]
        dchars = [c for c in chars if inb(c) and base(c) == DAY_FONT and sz(c) == 10.0]
        tops = []
        for c in sorted(dchars, key=lambda c: c['top']):
            if not tops or c['top'] - tops[-1] > 3:
                tops.append(c['top'])
        lchars = [c for c in chars if inb(c) and base(c) == LABEL_FONT and c['size'] < LABEL_MAX]

        def cell_of(c, pad_left):
            col = [i for i, x in enumerate(lefts) if x - pad_left <= c['x0'] < x - pad_left + COL_W]
            row = [i for i, t in enumerate(tops) if t - ROW_UP <= c['top'] < t - ROW_UP + ROW_H]
            return (row[0], col[0]) if len(col) == 1 and len(row) == 1 else None

        # 日付の数字は行ごとに左から並べた「語」(空白で区切る) で出す。1 行目の数字は前に空白文字があり、
        # pdfplumber の x がずれることがある (10 月の 1・2 が 1 列左に出る)。列は build が暦から決め、
        # ここでは並びと、目安としての x だけを出す
        day_rows = []
        for t in tops:
            row = sorted([c for c in dchars if abs(c['top'] - t) < 3], key=lambda c: c['x0'])
            toks, cur = [], None
            for c in row:
                if not c['text'].strip():
                    cur = None
                    continue
                if cur is None:
                    cur = {'text': '', 'x0': r2(c['x0'])}
                    toks.append(cur)
                cur['text'] += c['text']
            day_rows.append(toks)
        # 品目ラベルは座標でマス (行 r × 列 c) に振り分ける
        cells, stray, seen = {}, [], set()
        dupes = 0
        for c in lchars:
            if not c['text'].strip():
                continue
            # 同じ文字が同じ位置に 2 度刷られていることがある (五箇庄 月山・草野・赤川の 1 月の水曜日)。1 つにする
            key = (c['text'], round(c['x0'], 2), round(c['top'], 2), sz(c))
            if key in seen:
                dupes += 1
                continue
            seen.add(key)
            k = cell_of(c, 5.0)
            if k is None:
                stray.append({'text': c['text'], 'x0': r2(c['x0']), 'top': r2(c['top'])})
                continue
            cells.setdefault(k, []).append(c)
        out_cells = [{'r': r, 'c': ci, 'labels': [join_line(ln) for ln in group_lines(v)]}
                     for (r, ci), v in sorted(cells.items())]
        notes = [join_line(ln) for ln in group_lines([c for c in chars if inb(c) and sz(c) == 9.0])]
        # ブロック内で、見出し・曜日・日付・ラベル・注記のどれでもない字 (0 であるべき)
        known = lambda c: (c in hl or (base(c) == 'SeuratProN-EB' and sz(c) in (12.0, 13.0, 18.0))
                           or base(c) == DAY_FONT or (base(c) == LABEL_FONT and c['size'] < LABEL_MAX) or sz(c) == 9.0)
        other = join_line([c for c in chars if inb(c) and c['text'].strip() and not known(c)])
        months.append({
            'head': head, 'x0': r2(bx0), 'top': r2(btop), 'rows': len(tops),
            'cols': [{'text': c['text'], 'x0': r2(c['x0'])} for c in cols],
            'row_tops': [r2(t) for t in tops],
            'day_rows': day_rows, 'cells': out_cells, 'dup_label_chars': dupes, 'notes': notes, 'stray': stray,
            'label_sizes': sorted({sz(c) for c in lchars}), 'other': other,
        })
    title = [join_line(ln) for ln in group_lines([c for c in chars if c['top'] < 100 and c['size'] >= 11 and c['x0'] < 280], tol=8)]
    # 上の 4 つの枠 (枠の線は x 67-229 / 246-407 / 424-586 / 603-765)。枠の間で切ってから、行ごとに x 順でつなぐ
    BOX_X = [(40, 238), (238, 416), (416, 595), (595, 800)]
    top = [c for c in chars if 125 < c['top'] < 198]
    boxes = []
    for x0, x1 in BOX_X:
        cs = [c for c in top if x0 <= c['x0'] < x1]
        lines = lambda sel: [join_line(ln).replace(' ', '').replace('\u3000', '') for ln in group_lines([c for c in cs if sel(c)], tol=3)]
        boxes.append({
            'title': ''.join(lines(lambda c: sz(c) in (15.0, 20.0))),
            # 収集日の文は 2 行 (「1・3・4・（5）回目の」/「火曜日」) のことがある。行の順につなぐ
            'rule': ''.join(lines(lambda c: sz(c) in (10.0, 11.5, 13.0))),
            'note': ''.join(lines(lambda c: sz(c) == 6.0)),
            # 品目の説明 (「ビニール・プラスチック」「ゴム・ポリ製品」など)。行ごと
            'sub': lines(lambda c: base(c) == LABEL_FONT and sz(c) in (8.0, 12.0)),
        })
    # 塗りは描いた順に並べる (pdfplumber の rects・curves は種類ごとに分かれて順が失われるので、
    # pdfminer の layout を順にたどる)。後から描いた塗りが前の塗りを隠すので、verify は順に重ねて見える色を決める
    H = page.height
    seq = []
    def walk(o):
        for c in o:
            if isinstance(c, LTFigure):
                walk(c)
            elif isinstance(c, LTCurve) and c.fill:
                seq.append(c)
    walk(page.layout)
    fills = [{'x0': r2(c.x0), 'x1': r2(c.x1), 'top': r2(H - c.y1), 'bottom': r2(H - c.y0),
              'fill': [round(v, 3) for v in (c.non_stroking_color or [])],
              'pts': [[r2(x), r2(H - y)] for x, y in c.pts]}
             for c in seq if 200 < H - c.y1 < 1000]
    return {'title': title, 'boxes': boxes, 'months': months, 'fills': fills}


if __name__ == '__main__':
    json.dump({p: read(p) for p in sys.argv[1:]}, sys.stdout, ensure_ascii=False)
