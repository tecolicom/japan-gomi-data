"""宇和島市「ごみ出しカレンダー」PDF 1 本 → JSON (標準出力)。

文字はすべてアウトライン (chars 0) なので、日付も品目も文字では読めない。
- 月の枠: 紺の帯 (CMYK 1,1,0,0、幅 約250pt・高さ 20pt) が 12 本。上から左から順に 4月〜3月。
- マス: 帯の左端から 7 列、帯の上端から 31.3pt 下を 1 段目として 5 段 (段の高さ 約 31pt)。罫線の位置で確かめる。
  6 週目のある月は 5 段目のマスを斜線で割り、左上が 5 週目・右下が 6 週目の日。
- 日付: マスの位置と暦から決める (年度: 4〜12月は 2026年、1〜3月は 2027年)。
- 品目: マスの中の塗りの図形 (アイコン) の色。色は ICONS (引数の JSON) と ±0.03 で照合する。
- 休: マスの中の黒い ✕ (塗りの曲線、ほぼ正方形 9〜15pt)。
- 一部の PDF は、アイコンを 1 つだけ画像 (ラスタ) で貼っている (2026-09-30 の「燃」など)。マスの中の画像は
  描画して色相を測り、アイコンの色相 (ICONS の CMYK を RGB にしたもの) と ±25° で照合する。合わなければ止まる。
日付の無いマスにアイコンがあれば止まる。帯が 12 本でない、罫線が合わないときも止まる。
"""
import calendar, colorsys, json, statistics, sys
import pdfplumber

MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]
COL_X = [0, 36.1, 71.7, 107.3, 143.0, 178.6, 214.2, 249.8]   # 帯の左端からの列の境
ROW_Y = [31.3, 62.5, 93.4, 124.3, 154.8, 185.6]              # 帯の上端からの段の境 (5 段)


def near(a, b, tol=0.03):
    return all(abs(x - y) <= tol for x, y in zip(a, b)) and len(a) == len(b)


def hue_of_cmyk(c):
    r, g, b = [(1 - x) * (1 - c[3]) for x in c[:3]]
    return colorsys.rgb_to_hsv(r, g, b)[0] * 360


def hue_diff(a, b):
    d = abs(a - b) % 360
    return min(d, 360 - d)


def image_label(page, im, icons, path):
    pic = page.crop((im['x0'], im['top'], im['x1'], im['bottom'])).to_image(resolution=144).original.convert('RGB')
    hues = []
    px = pic.get_flattened_data() if hasattr(pic, 'get_flattened_data') else pic.getdata()
    for r, g, b in px:
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s > 0.35 and v > 0.3:
            hues.append(h * 360)
    if len(hues) < 20:
        raise SystemExit(f'{path}: マスの中の画像 ({im["x0"]:.0f},{im["top"]:.0f}) に色が無い')
    h = statistics.median(hues)
    best = sorted(((hue_diff(h, hue_of_cmyk(ic['cmyk'])), ic['label']) for ic in icons))
    if best[0][0] > 25 or best[1][0] - best[0][0] < 15:
        raise SystemExit(f'{path}: マスの中の画像の色相 {h:.0f}° がアイコンと決まらない ({best[:2]})')
    return best[0][1]


def main(path, icons_json):
    icons = json.loads(icons_json)
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページ数 {len(pdf.pages)}')
    p = pdf.pages[0]
    bars = [o for o in p.rects if o.get('fill') and near(o.get('non_stroking_color') or (), (1, 1, 0, 0))
            and 245 < o['x1'] - o['x0'] < 255 and 18 < o['bottom'] - o['top'] < 22]
    bars.sort(key=lambda o: (round(o['top']), o['x0']))
    if len(bars) != 12:
        raise SystemExit(f'{path}: 月の帯が {len(bars)} 本')
    hlines = [l for l in p.lines if abs(l['top'] - l['bottom']) < 0.5]
    vlines = [l for l in p.lines if abs(l['x0'] - l['x1']) < 0.5]
    blocks = []
    for i, b in enumerate(bars):
        x0, top = b['x0'], b['top']
        # 罫線の確かめ: 段の境 (1〜5 本目) と列の境 (1〜6 本目) に線がある
        for dy in ROW_Y[:5]:
            if not any(abs(l['top'] - (top + dy)) < 1.2 and l['x0'] < x0 + 40 and l['x1'] > x0 + 210 for l in hlines):
                raise SystemExit(f'{path}: {MONTHS[i]}月 の段の罫線 (+{dy}) が無い')
        for dx in COL_X[1:7]:
            if not any(abs(l['x0'] - (x0 + dx)) < 1.2 and l['top'] < top + 40 and l['bottom'] > top + 150 for l in vlines):
                raise SystemExit(f'{path}: {MONTHS[i]}月 の列の罫線 (+{dx}) が無い')
        m = MONTHS[i]
        y = 2026 if m >= 4 else 2027
        first = (calendar.weekday(y, m, 1) + 1) % 7   # 日曜 = 0
        ndays = calendar.monthrange(y, m)[1]
        cells = {}
        for d in range(1, ndays + 1):
            k = first + d - 1
            r, c = divmod(k, 7)
            cells.setdefault((min(r, 4), c), []).append((r, f'{y}-{m:02d}-{d:02d}'))
        blocks.append((x0, top, m, cells))

    def locate(o):
        cx, cy = (o['x0'] + o['x1']) / 2, (o['top'] + o['bottom']) / 2
        for x0, top, m, cells in blocks:
            if not (x0 + COL_X[0] <= cx < x0 + COL_X[7] and top + ROW_Y[0] <= cy < top + ROW_Y[5]):
                continue
            c = max(i for i in range(7) if cx >= x0 + COL_X[i])
            r = max(i for i in range(5) if cy >= top + ROW_Y[i])
            ds = cells.get((r, c))
            if not ds:
                raise SystemExit(f'{path}: {m}月 の日付の無いマス (段{r + 1} 列{c + 1}) に図形がある')
            if len(ds) == 1:
                return ds[0][1]
            # 斜線で割ったマス: 左上 (fx+fy<1) が 5 週目、右下が 6 週目
            fx = (cx - x0 - COL_X[c]) / (COL_X[c + 1] - COL_X[c])
            fy = (cy - top - ROW_Y[r]) / (ROW_Y[r + 1] - ROW_Y[r])
            return ds[0][1] if fx + fy < 1 else ds[1][1]
        return None

    days, kyu, images = {}, [], []
    for im in p.images:
        d = locate(im)
        if d is None:
            continue
        lab = image_label(p, im, icons, path)
        if lab in days.setdefault(d, []):
            raise SystemExit(f'{path}: {d} に「{lab}」のアイコンが 2 つ (画像)')
        days[d].append(lab)
        images.append({'date': d, 'label': lab})
    for o in p.curves + p.rects:
        if not o.get('fill'):
            continue
        col = tuple(o.get('non_stroking_color') or ())
        w, h = o['x1'] - o['x0'], o['bottom'] - o['top']
        hit = [ic for ic in icons if near(col, ic['cmyk'])]
        if hit and w >= 5 and h >= 5:
            d = locate(o)
            if d is None:
                continue  # 凡例など月の枠の外
            lab = hit[0]['label']
            if lab in days.setdefault(d, []):
                raise SystemExit(f'{path}: {d} に「{lab}」のアイコンが 2 つ')
            days[d].append(lab)
        elif near(col, (0, 0, 0, 1)) and 9 <= w <= 15 and 9 <= h <= 15 and abs(w - h) < 1.5:
            d = locate(o)
            if d is not None:
                kyu.append(d)
    json.dump({'days': dict(sorted(days.items())), 'kyu': sorted(set(kyu)), 'images': images}, sys.stdout, ensure_ascii=False)


main(sys.argv[1], sys.argv[2])
