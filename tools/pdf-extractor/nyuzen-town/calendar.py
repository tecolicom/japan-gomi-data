"""入善町 ごみ・リサイクルカレンダー (令和8年度) の 1 ページを読み、JSON で出す。

PDF は A3 縦 1 ページで、文字 (テキスト層) と図形 (ベクタ) でできている。画像は凡例の識別マークと QR だけ。
- 見出し: 地区名・収集区分と曜日 (「火・木・土曜日」「水曜日」「第2水曜日」「第1水曜日の●印はリサイクルの日です。」)
- 暦: 2 列 × 6 段の 12 か月。月ごとに見出し行 (日〜土) と 5 段のマス (49.6pt × 20.6pt)。
  6 週ある月は 5 段目の日曜のマスが「24/31」のように 2 日分になる。
- マスの図形 (塗り色と大きさで区分を決める。どれにも当たらない大きさ 15pt 以上の図形は throw):
    燃やせるごみ           シアン (C=1) の袋 16.2 × 16.7
    燃やせないごみ(ビニール)  白い袋 15.3 × 11.6 (+ 結び目 7.3 × 4.2)
    燃やせないごみ(金属)     マゼンタ (M=1) の袋 16.2 × 16.7
    リサイクルの日 (●)      緑 (C=.9 Y=1) の丸 18.4 × 18.4 (日の数字の下)
- マスの文字: 日の数字 (高さ 16.3)、祝日名 (高さ 5 前後)、「特」(特別収集)、「休」
- 月の下の注記 (高さ 8.5 の文字): 「5月1日（金）と…を特別収集します。」など

usage: python3 calendar.py <pdf>
"""
import json
import re
import sys

import pdfplumber

CELL_W = 49.6
CELL_H = 20.55
ROWS = 6  # 6 週ある月 (2026年8月) は 6 段目がある。ふつうは 5 段で、その下は月の注記
WEEKDAYS = '日月火水木金土'

ICONS = [
    # (区分, 色, 幅, 高さ)
    ('burnable', (1.0, 0.0, 0.0, 0.0), 16.2, 16.7),
    ('non_burnable_vinyl', (0.0, 0.0, 0.0, 0.0), 15.3, 11.6),
    ('non_burnable_metal', (0.0, 1.0, 0.0, 0.0), 16.2, 16.7),
    ('recycle', (0.9, 0.0, 1.0, 0.0), 18.4, 18.4),
]


def color(o):
    c = o.get('non_stroking_color')
    return tuple(round(float(v), 2) for v in c) if isinstance(c, (list, tuple)) else None


def classify(o):
    w = o['x1'] - o['x0']
    h = o['bottom'] - o['top']
    for name, col, iw, ih in ICONS:
        if color(o) == col and abs(w - iw) < 0.6 and abs(h - ih) < 0.6:
            return name
    return None


def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページ数 {len(pdf.pages)} (1 のはず)')
    page = pdf.pages[0].dedupe_chars()
    words = page.extract_words()

    # 月の見出し行: 「日 月 火 水 木 金 土」が同じ高さに並ぶ。高さ 14.2 の字。
    hdr = [w for w in words if w['text'] in WEEKDAYS and abs((w['bottom'] - w['top']) - 14.2) < 0.5]
    rows = {}
    for w in hdr:
        rows.setdefault(round(w['top'], 1), []).append(w)
    blocks = []
    for top, ws in sorted(rows.items()):
        ws.sort(key=lambda w: w['x0'])
        if len(ws) != 14:
            raise SystemExit(f'{path}: 見出し行 top={top} の曜日が {len(ws)} 個 (14 のはず)')
        for half in (ws[:7], ws[7:]):
            if ''.join(w['text'] for w in half) != WEEKDAYS:
                raise SystemExit(f'{path}: 見出し行の曜日の並びが違う: {[w["text"] for w in half]}')
            mon = half[1]  # 月曜の見出しはマスの中央にある (日曜は月の名前と同居して右に寄る)
            x0 = (mon['x0'] + mon['x1']) / 2 - CELL_W / 2 - CELL_W
            blocks.append({'x0': x0, 'top': top, 'grid_top': top + 13.7})
    if len(blocks) != 12:
        raise SystemExit(f'{path}: 月のブロックが {len(blocks)} 個')

    # 月の名前: 見出しの日曜のマスの左にある数字 + 「月」
    chars = page.chars
    for b in blocks:
        cs = [c for c in chars if b['x0'] - 2 <= c['x0'] < b['x0'] + 30 and b['top'] - 4 <= c['top'] <= b['top'] + 12]
        s = ''.join(c['text'] for c in sorted(cs, key=lambda c: c['x0']))
        m = re.match(r'^(\d{1,2})月', s)
        if not m:
            raise SystemExit(f'{path}: 月の名前が読めない: {s!r} at {b}')
        b['month'] = int(m.group(1))
    order = sorted(blocks, key=lambda b: (b['top'], b['x0']))
    months = [b['month'] for b in order]
    if months != [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]:
        raise SystemExit(f'{path}: 月の並びが違う: {months}')

    def locate(x, y):
        """点 (x, y) を含むマスの (月, 列, 段)。暦の外なら None。"""
        for b in blocks:
            if b['x0'] <= x < b['x0'] + 7 * CELL_W and b['grid_top'] <= y < b['grid_top'] + ROWS * CELL_H:
                return b['month'], int((x - b['x0']) // CELL_W), int((y - b['grid_top']) // CELL_H)
        return None

    # 日の数字 (高さ 16.3)。マスの番号 → 日。
    cells = {}
    for w in words:
        if abs((w['bottom'] - w['top']) - 16.3) > 0.5:
            continue
        if not re.fullmatch(r'\d{1,2}(/\d{1,2})?', w['text']):
            continue
        loc = locate((w['x0'] + w['x1']) / 2, (w['top'] + w['bottom']) / 2)
        if loc is None:
            continue
        if loc in cells:
            raise SystemExit(f'{path}: マス {loc} に日の数字が 2 つ: {cells[loc]} / {w["text"]}')
        cells[loc] = w['text']

    def year(m):
        return 2026 if m >= 4 else 2027

    import datetime as dt
    # 暦と突き合わせる: 各マスの日が、その月の何列目・何段目にあるべきか。
    date_of = {}
    for (m, col, row), text in cells.items():
        days = [int(t) for t in text.split('/')]
        for d in days:
            wd = (dt.date(year(m), m, d).isoweekday()) % 7  # 日=0
            if wd != col:
                raise SystemExit(f'{path}: {m}/{d} が {WEEKDAYS[col]} 列にある (実際は {WEEKDAYS[wd]})')
        date_of[(m, col, row)] = [f'{year(m)}-{m:02d}-{d:02d}' for d in days]
    for b in blocks:
        m = b['month']
        n = (dt.date(year(m) + (m == 12), m % 12 + 1, 1) - dt.date(year(m), m, 1)).days
        got = sorted(int(d[-2:]) for k, v in date_of.items() if k[0] == m for d in v)
        if got != list(range(1, n + 1)):
            raise SystemExit(f'{path}: {m} 月の日が揃わない: {got}')

    out = {}
    unknown = []
    for o in page.curves:
        w = o['x1'] - o['x0']
        h = o['bottom'] - o['top']
        loc = locate((o['x0'] + o['x1']) / 2, (o['top'] + o['bottom']) / 2)
        if loc is None:
            continue
        if o.get('fill') is not True:
            continue  # 輪郭だけの図形 (白い袋の縁など。縁の色は地区で黒とマゼンタがある)
        name = classify(o)
        if name is None:
            # 白い袋の結び目 (7.3 × 4.2) と小さい飾りは無視する。大きい図形が分からなければ止める。
            if w >= 15 or h >= 15:
                unknown.append((loc, round(w, 1), round(h, 1), color(o)))
            continue
        if loc not in date_of:
            raise SystemExit(f'{path}: 日の無いマス {loc} に {name}')
        ds = date_of[loc]
        if len(ds) != 1:
            raise SystemExit(f'{path}: 2 日分のマス {loc} ({ds}) に {name}。どちらの日か決められない')
        out.setdefault(ds[0], set()).add(name)
    if unknown:
        raise SystemExit(f'{path}: 分からない図形: {unknown[:5]}')

    # マスの中の「特」「休」
    marks = {}
    for w in words:
        if w['text'] not in ('特', '休'):
            continue
        loc = locate((w['x0'] + w['x1']) / 2, (w['top'] + w['bottom']) / 2)
        if loc is None:
            continue
        ds = date_of.get(loc)
        if not ds or len(ds) != 1:
            raise SystemExit(f'{path}: 「{w["text"]}」が日の無いマス {loc} にある')
        marks.setdefault(ds[0], []).append(w['text'])

    # マスの中の祝日名 (高さ 5 前後の字)。字ごとにマスへ割り当ててから組む
    holidays = {}
    for c in chars:
        if not (4 <= c['bottom'] - c['top'] <= 6.5) or not c['text'].strip():
            continue
        loc = locate((c['x0'] + c['x1']) / 2, (c['top'] + c['bottom']) / 2)
        if loc is None:
            continue
        ds = date_of.get(loc)
        if not ds or len(ds) != 1:
            raise SystemExit(f'{path}: 祝日名の字 {c["text"]} が 1 日のマスに無い {loc}')
        holidays.setdefault(ds[0], []).append(c)
    holidays = {d: ''.join(c['text'] for c in sorted(v, key=lambda c: (round(c['top']), c['x0'])))
                for d, v in sorted(holidays.items())}

    # 月の下の注記: 高さ 8.5 の字のうち、暦の月ブロックの 5 段目の下 (次の見出しまで) にあるもの。
    # 行に分けるのは字の top で。extract_text_lines は欄外の縦書きの字を同じ行に混ぜるので使わない。
    merged = {}
    for b in blocks:
        top0 = b['grid_top'] + 5 * CELL_H - 2
        cs = [c for c in chars if abs((c['bottom'] - c['top']) - 8.5) < 0.6
              and b['x0'] - 15 <= c['x0'] < b['x0'] + 7 * CELL_W and top0 <= c['top'] < top0 + 32]
        lines_ = {}
        for c in cs:
            lines_.setdefault(round(c['top']), []).append(c)
        text_ = ''.join(''.join(c['text'] for c in sorted(v, key=lambda c: c['x0'])) for _, v in sorted(lines_.items()))
        if text_:
            merged[b['month']] = text_

    text = page.extract_text()
    print(json.dumps({
        'header_text': text.split('4月')[0],
        'days': {d: sorted(v) for d, v in sorted(out.items())},
        'marks': marks,
        'holidays': holidays,
        'notes': {str(m): t for m, t in merged.items()},
    }, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main(sys.argv[1])
