"""射水市ごみ収集カレンダー (地区別 PDF) の表を読む。使い方: python extract.py <pdf>... → JSON

PDF は 1 ページの年間表。左から 収集区域 | 曜日 | 分類 | 4月 … 3月 の列。
列の境目は見出し行 (y≈138) を縦に横切る罫線で決める。行の境目は列ごとに、その列の中央を
横に横切る罫線で決める (収集区域・分類の欄は複数行の結合セルがある)。

読むもの:
  - 日付欄: 各マスの数字 (全角・半角)。マスの塗り (桃色 = 祝日等の振替収集日)。
  - 曜日欄: 黒字の規則 (例「第１金曜日」) と赤字の例外 (例「1月は1月8日」)。
  - 分類欄: アイコン (塗りつぶしの曲線) の色。色 → 品目は凡例の行で確かめる。
  - 収集区域欄: 文字列 (地区名)。
未知の形は黙って読み飛ばさず例外にする。
"""
import hashlib
import json, re, sys
import pdfplumber

Z2H = str.maketrans('０１２３４５６７８９', '0123456789')
HEADER_Y = 138
# 祝日等の振替収集日のマスの塗り (PDF によって 2 通り)
PINK = ((1.0, 0.627, 0.753), (1.0, 0.651, 0.651))


def merge(vals, tol=2.0):
    out = []
    for v in sorted(vals):
        if out and v - out[-1] <= tol:
            continue
        out.append(v)
    return out


def col_bounds(page):
    """見出し行を縦に横切る罫線 16 本 (左端・収集区域|曜日|分類|4月…3月|右端) と、使った見出しの y。"""
    for hy in (138, 144):
        xs = merge([o['x0'] for o in page.lines + page.rects + page.curves
                    if (o['x1'] - o['x0']) < 1.5 and o['top'] < hy < o['bottom']])
        if len(xs) == 16:
            return xs, hy
    raise ValueError(f'見出し行の縦罫線が 16 本でない: {len(xs)} {xs}')


def hlines(page, x, ytop, ybot):
    ys = []
    for o in page.lines + page.rects + page.curves:
        if (o['bottom'] - o['top']) < 1.5 and o['x0'] <= x <= o['x1'] and ytop - 2 <= o['top'] <= ybot + 2:
            ys.append(o['top'])
    return merge(ys)


def text_in(chars, x0, x1, y0, y1, color=None):
    cs = [c for c in chars if x0 <= (c['x0'] + c['x1']) / 2 <= x1 and y0 <= (c['top'] + c['bottom']) / 2 <= y1]
    if color is not None:
        cs = [c for c in cs if rgb2(c['non_stroking_color']) == color]
    lines = {}
    for c in sorted(cs, key=lambda c: (c['top'], c['x0'])):
        key = next((k for k in lines if abs(k - c['top']) < 3), c['top'])
        lines.setdefault(key, []).append(c)
    return [''.join(c['text'] for c in sorted(v, key=lambda c: c['x0'])) for k, v in sorted(lines.items())]


def overlaps(chars):
    """同じ場所に重なった文字 (旧版の文字が下に残っているもの) を返す。"""
    out = []
    cs = sorted(chars, key=lambda c: (round(c['top']), c['x0']))
    for i, a in enumerate(cs):
        for b in cs[i + 1:i + 8]:
            if abs(a['top'] - b['top']) < 2 and abs(a['x0'] - b['x0']) < 2 and a['text'] != b['text']:
                out.append({'x': round(a['x0'], 1), 'y': round(a['top'], 1), 'texts': [a['text'], b['text']]})
    return out


def rgb2(c):
    r = rgb(c)
    return tuple(round(v, 2) for v in r) if r else None


def rgb(c):
    if not c or not all(isinstance(v, (int, float)) for v in c):
        return None
    return tuple(round(v, 3) for v in c)


# アイコンの色 → 品目。PDF によって色合いが 2 通りある。アイコンの白抜き文字にその品目の字が
# 入っていることも確かめる (旧版の字が下に残っていることがある: 缶のアイコンに「燃缶」)
ICON = [
    ('non_burnable', '燃えないごみ', [(0.306, 0.565, 0.988)], ('燃',)),
    ('plastic', 'プラスチック資源', [(1.0, 0.753, 0.0), (0.969, 0.573, 0.0)], ('プラ',)),
    ('paper', '紙容器', [(0.439, 0.188, 0.627), (0.475, 0.176, 0.545)], ('紙',)),
    ('pet_bottle', 'ペットボトル', [(0.925, 0.188, 0.133), (0.976, 0.067, 0.043)], ('ペットボトル',)),
    ('beverage_can', '空き缶', [(0.0, 0.125, 0.376), (0.082, 0.102, 0.514)], ('缶',)),
    ('glass_bottle', '空きびん', [(0.22, 0.341, 0.141), (0.0, 0.38, 0.18)], ('びん', 'ビン')),
]


def icon_category(path, icon, outlined=False):
    hit = [(k, glyphs) for k, _, colors, glyphs in ICON if tuple(icon['color']) in colors]
    if len(hit) != 1:
        raise ValueError(f'{path}: アイコンの色が未知 {icon}')
    k, glyphs = hit[0]
    # アウトライン化した PDF (放生津②) は字が形なので色だけで決める。build が書き起こしと突き合わせる
    if not outlined and not any(g in icon['white'] for g in glyphs):
        raise ValueError(f'{path}: アイコンの色 ({k}) と文字 {icon["white"]!r} が合わない (y={icon["y"]})')
    return k


def glyphs(page, x0, x1, y0, y1):
    """アウトライン化した数字 (放生津②) の形。マスの中の塗りつぶした曲線を、外形の中に入る穴ごとに
    1 字にまとめ、字ごとに「外形の左上からの各点の位置 (0.1pt 単位)」のハッシュを返す。どの形がどの数字かは build が書き起こしと突き合わせる。"""
    cs = [o for o in page.curves if o.get('fill') and x0 < (o['x0'] + o['x1']) / 2 < x1 and y0 < (o['top'] + o['bottom']) / 2 < y1]
    cs.sort(key=lambda o: -(o['x1'] - o['x0']) * (o['bottom'] - o['top']))
    outer = []
    for o in cs:
        host = next((g for g in outer if g[0]['x0'] - 0.2 <= o['x0'] and o['x1'] <= g[0]['x1'] + 0.2
                     and g[0]['top'] - 0.2 <= o['top'] and o['bottom'] <= g[0]['bottom'] + 0.2), None)
        if host:
            host.append(o)
        else:
            outer.append([o])
    out = []
    for g in sorted(outer, key=lambda g: g[0]['x0']):
        x0g, t0 = g[0]['x0'], g[0]['top']
        pts = ';'.join(','.join(f'{a - x0g:.1f}:{b - t0:.1f}' for a, b in o['pts']) for o in g)
        out.append(hashlib.sha1(pts.encode()).hexdigest()[:12])
    return out


def analyze(path, outlined=False):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise ValueError(f'{path}: ページ数 {len(pdf.pages)}')
    page = pdf.pages[0]
    xs, hy = col_bounds(page)
    # 行の境目 (4月の列)。表の下端 = 罫線の間隔が 45pt を超える手前。
    # 表の下端 = 右端の縦罫線が見出しから途切れずに続く所まで (月の間の縦罫線は大島の横断見出しの行で切れる)
    segs = sorted((o['top'], o['bottom']) for o in page.lines + page.rects + page.curves
                  if (o['x1'] - o['x0']) < 1.5 and abs(o['x0'] - xs[15]) < 2)
    end = None
    for a, b in segs:
        if end is None:
            if a <= hy <= b + 1:
                end = b
        elif a <= end + 2.5:
            end = max(end, b)
    if end is None:
        raise ValueError(f'{path}: 月の縦罫線が見つからない')
    ys = hlines(page, (xs[3] + xs[4]) / 2, 120, end)
    rows_y = [y for y in ys if y <= end + 2]
    # 縦罫線が下の凡例へ少しはみ出す PDF がある (戸破 16pt、放生津② 9pt)。はみ出した先の横線は
    # 一部の列にしか無いので、全部の月の欄に通っている最後の横罫線を表の下端とする
    def full(y):
        return all(any(abs(v - y) < 2 for v in hlines(page, (xs[k] + xs[k + 1]) / 2, y - 3, y + 3)) for k in range(3, 15))
    while rows_y and not full(rows_y[-1]):
        rows_y.pop()
    if len(rows_y) < 3:
        raise ValueError(f'{path}: 表の下端の横罫線が見つからない')
    stray = [c['text'] for c in page.chars if xs[3] < c['x0'] < xs[15] and rows_y[-1] + 1 < c['top'] < end
             and c['text'].translate(Z2H).isdigit() and c['size'] > 12]
    if stray:
        raise ValueError(f'{path}: 表の下端 ({rows_y[-1]:.0f}) より下に日付らしい数字 {stray}')
    if outlined and any(o.get('fill') and rgb(o['non_stroking_color']) == (0.0, 0.0, 0.0) and xs[3] < o['x0'] < xs[15]
                        and rows_y[-1] + 1 < o['top'] < end and o['bottom'] - o['top'] > 7.5 for o in page.curves):
        raise ValueError(f'{path}: 表の下端 ({rows_y[-1]:.0f}) より下に日付の大きさの字の形がある')
    # 見出し行 = 見出しの y をはさむ 2 本の横罫線の間
    head = [y for y in rows_y if y < hy][-1]
    rows_y = rows_y[rows_y.index(head):]
    top, bottom = rows_y[1], rows_y[-1]  # rows_y[0..1] は見出し行
    months = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]  # アウトライン化した PDF は見出しも形なので読まない
    if not outlined:
        # 見出しの月
        months = []
        for i in range(3, 15):
            t = ''.join(text_in(page.chars, xs[i], xs[i + 1], rows_y[0], rows_y[1])).translate(Z2H)
            m = re.fullmatch(r'(\d{1,2})月', t)
            if not m:
                raise ValueError(f'{path}: 月の見出しが読めない: {t!r}')
            months.append(int(m.group(1)))
        if months != [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]:
            raise ValueError(f'{path}: 月の並びが想定外 {months}')
        hdr = [''.join(text_in(page.chars, xs[i], xs[i + 1], rows_y[0], rows_y[1])) for i in range(3)]
        if hdr != ['収集区域', '曜日', '分類']:
            raise ValueError(f'{path}: 見出しが想定外 {hdr}')
    # 分類欄のアイコン (塗りつぶした角丸の曲線。輪郭線だけの複製は除く)
    icons_all = []
    for o in page.curves + page.rects:
        if not (o.get('fill') and xs[2] < (o['x0'] + o['x1']) / 2 < xs[3]
                and top < (o['top'] + o['bottom']) / 2 < bottom and 12 < o['width'] < 45 and 12 < o['height'] < 45):
            continue
        inside = [c for c in page.chars if o['x0'] <= (c['x0'] + c['x1']) / 2 <= o['x1']
                  and o['top'] <= (c['top'] + c['bottom']) / 2 <= o['bottom']]
        icons_all.append({'obj': o, 'text': ''.join(c['text'] for c in inside),
                          'white': ''.join(c['text'] for c in inside if rgb2(c['non_stroking_color']) == (1.0, 1.0, 1.0))})
    colcells = {}
    for name, i in (('area', 0), ('label', 1), ('cat', 2)):
        # 結合セルの境目は必ず行の境目のどれかと同じ高さ。それ以外の横線 (アウトライン化した字の横画) は除く
        cy = [y for y in hlines(page, (xs[i] + xs[i + 1]) / 2, top, bottom) if top - 2 <= y <= bottom + 2
              and any(abs(y - v) < 1 for v in rows_y)]
        if name == 'cat':
            # 結合セルの中を薄い罫線が通っていることがある (アイコンの真ん中を横切る線)。境目として扱わない
            cy = [y for y in cy if not any(i['obj']['top'] + 3 < y < i['obj']['bottom'] - 3 for i in icons_all)]
        colcells[name] = cy
    def cell_of(name, y0, y1):
        cy = colcells[name]
        for a, b in zip(cy, cy[1:]):
            if a - 2 <= y0 and y1 <= b + 2:
                return (a, b)
        raise ValueError(f'{path}: {name} 欄で {y0:.1f}-{y1:.1f} を含むマスが無い {cy}')
    pinks = [o for o in page.rects + page.curves if o.get('fill') and rgb(o['non_stroking_color']) in PINK]
    rows = []
    for y0, y1 in zip(rows_y[1:], rows_y[2:]):
        r = {'y': [round(y0, 1), round(y1, 1)], 'dates': {}, 'pink': {}}
        # 月の欄をまたいで書いた見出し (大島「缶・びん・ペットボトル・…」) の行
        span = ''.join(text_in(page.chars, xs[3], xs[15], y0, y1)).translate(Z2H)
        if span and not re.fullmatch(r'[\d/ ]+', span):
            r['span'] = span
            r.pop('dates'); r.pop('pink')
            rows.append(r)
            continue
        for k, m in enumerate(months):
            x0, x1 = xs[3 + k], xs[4 + k]
            cell = [c for c in page.chars if x0 <= (c['x0'] + c['x1']) / 2 <= x1 and y0 <= (c['top'] + c['bottom']) / 2 <= y1]
            # マスの上の罫線にかかった文字は、下のマスの塗りに覆われて見えない (中伏木の「12/26」。
            # 描画すると点にしか見えない)。日付として読まず hidden に記録する (build が既知のものか確かめる)
            hid = [c for c in cell if c['top'] < y0 + 0.5 or c['bottom'] > y1 - 0.5]
            if hid:
                r.setdefault('hidden', []).append({'month': m, 'text': ''.join(c['text'] for c in sorted(hid, key=lambda c: c['x0']))})
            if outlined:
                r['dates'][m] = None
                r.setdefault('glyphs', {})[m] = glyphs(page, x0, x1, y0, y1)
                r['pink'][m] = any(o['x0'] < (x0 + x1) / 2 < o['x1'] and o['top'] < (y0 + y1) / 2 < o['bottom'] for o in pinks)
                continue
            t = text_in([c for c in cell if c not in hid], x0, x1, y0, y1)
            s = ' '.join(t).translate(Z2H).strip()
            # 「15」= その月の 15 日。「4/30」= 別の月の日 (5 月の欄に 4 月 30 日を書いた例)
            # 1 マスに 2 つ書いた例もある (「12/26 27」= 12 月 26 日と 1 月 27 日)
            got = []
            for tok in s.split():
                mm = re.fullmatch(r'(?:(\d{1,2})/)?(\d{1,2})', tok)
                if not mm:
                    raise ValueError(f'{path}: 日付欄が想定外 {m}月 y={y0:.0f}: {s!r}')
                got.append([int(mm.group(1) or m), int(mm.group(2))])
            r['dates'][m] = got
            r['pink'][m] = any(o['x0'] < (x0 + x1) / 2 < o['x1'] and o['top'] < (y0 + y1) / 2 < o['bottom'] for o in pinks)
        la, lb = cell_of('label', y0, y1)
        r['label_cell'] = [round(la, 1), round(lb, 1)]
        r['label'] = text_in(page.chars, xs[1], xs[2], la, lb, (0.0, 0.0, 0.0))
        r['notes'] = text_in(page.chars, xs[1], xs[2], la, lb, (1.0, 0.0, 0.0))
        other = [t for t in text_in(page.chars, xs[1], xs[2], la, lb) if t not in r['label'] + r['notes']]
        r['label_other'] = other
        ca, cb = cell_of('cat', y0, y1)
        r['cat_cell'] = [round(ca, 1), round(cb, 1)]
        icons = []
        for i in icons_all:
            o = i['obj']
            if ca < (o['top'] + o['bottom']) / 2 < cb:
                icons.append({'x': round(o['x0'], 1), 'y': round(o['top'], 1), 'color': rgb(o['non_stroking_color']),
                              'text': i['text'], 'white': i['white']})
        # 同じ位置に同じ色のアイコンが重ねて描いてあることがある (塚原など)。1 つにまとめる
        uniq = {}
        for i in icons:
            uniq.setdefault((round(i['x']), round(i['y']), i['color']), i)
        r['icons'] = sorted(uniq.values(), key=lambda i: (i['x'], i['y']))
        r['cats'] = sorted({icon_category(path, i, outlined) for i in r['icons']})
        r['cat_text'] = text_in(page.chars, xs[2], xs[3], ca, cb)
        aa, ab = cell_of('area', y0, y1)
        r['area_cell'] = [round(aa, 1), round(ab, 1)]
        r['area'] = text_in(page.chars, xs[0], xs[1], aa, ab)
        rows.append(r)
    return {'file': path.split('/')[-1], 'cols': [round(x, 1) for x in xs], 'rows': rows,
            'overlaps': overlaps(page.chars),
            # 地区名の確かめ用: ページ全体の文字と、表の左の「燃えるごみ」の囲みの文字
            'text': page.extract_text() or '',
            'box': page.crop((0, top - 40, xs[0] - 1, page.height)).extract_text() or ''}


if __name__ == '__main__':
    args = sys.argv[1:]
    outlined = args[:1] == ['--outlined']
    if outlined:
        args = args[1:]
    print(json.dumps([analyze(p, outlined) for p in args], ensure_ascii=False, indent=1))
