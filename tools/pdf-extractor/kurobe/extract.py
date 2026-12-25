"""黒部市の地区別カレンダー PDF (1 ページ) を読み、日ごとの品目を JSON で出す。

使い方: python extract.py <pdf>

PDF にはテキスト層があり、カレンダーのマスに日の数字 (10pt) と品目名 (7pt。2 品目のマスは 6.3pt、
斜線で 2 日に分けたマスは 4.5pt) が文字で入っている。ここでは文字の座標でマスを決める (読み取り 1)。
あわせて、マスの塗り色を画像から読む (読み取り 2。照合用。品目名の文字とは別の道)。
「収集日（基準日）」の欄の文 (毎週火・金曜日 など) も返す (照合用)。

未対応の表記・位置は例外にする。黙って読み飛ばさない。
"""
import json
import sys
import calendar

import pdfplumber

LABELS = {'もやせる', 'ビニ・プラ', '金属・粗大', '資源物', '紙容器・段ボール', 'プラ資源', 'ビン・缶'}
WEEK = ['日', '月', '火', '水', '木', '金', '土']
# ブロックの並び: 3 列 × 4 段。左上から 4月, 5月, 6月 / 7月 … / 1月, 2月, 3月
MONTHS = [(2026, 4), (2026, 5), (2026, 6), (2026, 7), (2026, 8), (2026, 9),
          (2026, 10), (2026, 11), (2026, 12), (2027, 1), (2027, 2), (2027, 3)]
BIG_DIGITS = {'４': 4, '５': 5, '６': 6, '７': 7, '８': 8, '９': 9, '10': 10, '11': 11, '12': 12,
              '１': 1, '２': 2, '３': 3}
DPI = 200


def cx(w):
    return (w['x0'] + w['x1']) / 2


def cy(w):
    return (w['top'] + w['bottom']) / 2


def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページ数 {len(pdf.pages)} (1 を想定)')
    page = pdf.pages[0]
    raw = page.extract_words(extra_attrs=['size'])
    # 同じ語が同じ位置に二重に置かれていることがある (050023 の 1/2 の「休」)。1 つにまとめる
    words, dup = [], 0
    for w in raw:
        if any(v['text'] == w['text'] and abs(v['x0'] - w['x0']) < 1.5 and abs(v['top'] - w['top']) < 1.5
               and round(v['size'], 1) == round(w['size'], 1) for v in words):
            dup += 1
            continue
        words.append(w)

    # --- 曜日の見出し (8.8pt の 日〜土) から 12 のブロックを作る
    heads = [w for w in words if round(w['size'], 1) == 8.8 and w['text'] in WEEK]
    if len(heads) != 12 * 7:
        raise SystemExit(f'{path}: 曜日の見出しが {len(heads)} 個 (84 を想定)')
    sundays = sorted([w for w in heads if w['text'] == '日'], key=lambda w: (round(w['top']), w['x0']))
    blocks = []
    for i, sun in enumerate(sundays):
        row = sorted([w for w in heads if abs(w['top'] - sun['top']) < 1 and sun['x0'] - 1 <= w['x0'] <= sun['x0'] + 260],
                     key=lambda w: w['x0'])
        if [w['text'] for w in row] != WEEK:
            raise SystemExit(f'{path}: ブロック {i} の見出しが {"".join(w["text"] for w in row)}')
        cols = [cx(w) for w in row]
        step = (cols[-1] - cols[0]) / 6
        blocks.append({'i': i, 'ym': MONTHS[i], 'cols': cols, 'step': step,
                       'x0': cols[0] - step / 2, 'x1': cols[-1] + step / 2, 'head_bottom': row[0]['bottom']})
    tops = sorted({round(b['head_bottom']) for b in blocks})
    if len(tops) != 4:
        raise SystemExit(f'{path}: 見出しの段が {len(tops)}')
    for b in blocks:
        k = tops.index(round(b['head_bottom']))
        # 最下段は上の段と同じ高さで切る (その下に欄外の案内がある)
        b['y1'] = (tops[k + 1] - 35) if k + 1 < 4 else tops[k] + (tops[k] - tops[k - 1]) - 35

    # 大きい月の数字でブロックの月を確かめる
    bigs = [w for w in words if w['size'] >= 21.5 and w['text'] in BIG_DIGITS]
    for b in blocks:
        cand = [w for w in bigs if b['x0'] - 15 <= w['x0'] <= b['x0'] + 60 and 0 < b['head_bottom'] - w['bottom'] < 25]
        if len(cand) != 1 or BIG_DIGITS[cand[0]['text']] != b['ym'][1]:
            raise SystemExit(f'{path}: ブロック {b["i"]} の月の数字 {[w["text"] for w in cand]} が {b["ym"]} と合わない')

    # 月の見出しの帯 (大きい月の数字・「月」・英語の月名・年) にある注記。
    # 石田など 5 地区は 1 月と 2 月の見出しの右に「※冬季は資源物収集を停止する場合有。」がある。
    # 帯にある語は既知のものだけを許し、それ以外は例外にする
    EN = {'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
          'January', 'February', 'March'}
    month_notes = {}
    for b in blocks:
        band = [w for w in words if b['head_bottom'] - 45 < w['top'] < b['head_bottom'] - 10
                and b['x0'] - 20 <= w['x0'] <= b['x1']]
        for w in band:
            t = w['text']
            if t in BIG_DIGITS or t == '月' or t in EN or t in ('2026年', '2027年'):
                continue
            if t.startswith('※'):
                y, m = b['ym']
                month_notes.setdefault(f'{y}-{m:02d}', []).append(t)
                continue
            raise SystemExit(f'{path}: {b["ym"]} の見出しの帯に未知の語 {t}')

    def block_of(w):
        for b in blocks:
            if b['x0'] - 2 <= cx(w) <= b['x1'] + 2 and b['head_bottom'] < w['top'] < b['y1']:
                return b
        return None

    def col_of(b, w):
        d = [abs(cx(w) - c) for c in b['cols']]
        j = d.index(min(d))
        if d[j] > b['step'] / 2:
            raise SystemExit(f'{path}: {w["text"]} ({w["x0"]:.1f},{w["top"]:.1f}) が列に当たらない')
        return j

    # --- 日の数字 (10pt)
    cells = {}  # (block, col, rowtop) -> [numbers]
    for b in blocks:
        b['nums'] = []
    for w in words:
        if round(w['size'], 1) != 10.0 or not w['text'].isdigit():
            continue
        b = block_of(w)
        if b is None:
            continue
        y, m = b['ym']
        d = int(w['text'])
        if not 1 <= d <= calendar.monthrange(y, m)[1]:
            raise SystemExit(f'{path}: {y}-{m} に {d} 日は無い')
        j = col_of(b, w)
        wd = (calendar.weekday(y, m, d) + 1) % 7  # 日=0
        if wd != j:
            raise SystemExit(f'{path}: {y}-{m}-{d} が {WEEK[j]} の列にある (暦では {WEEK[wd]})')
        b['nums'].append({'d': d, 'col': j, 'top': w['top'], 'cx': cx(w), 'cy': cy(w), 'w': w})
    for b in blocks:
        y, m = b['ym']
        got = sorted(n['d'] for n in b['nums'])
        if got != list(range(1, calendar.monthrange(y, m)[1] + 1)):
            raise SystemExit(f'{path}: {y}-{m} の日の数字が揃わない: {got}')
        # 段 (週) にまとめる。斜線で分けたマスの下側の数字 (24/31 の 31 など) は同じ段に入る
        rows = []
        for n in sorted(b['nums'], key=lambda n: n['top']):
            if rows and n['top'] - rows[-1]['top'] < 20:
                rows[-1]['nums'].append(n)
            else:
                rows.append({'top': n['top'], 'nums': [n]})
        b['rows'] = rows

    def date_of(b, w):
        j = col_of(b, w)
        cand = [r for r in b['rows'] if r['top'] <= w['top'] + 1]
        if not cand:
            raise SystemExit(f'{path}: {w["text"]} ({w["x0"]:.1f},{w["top"]:.1f}) の上に日の段が無い')
        r = cand[-1]
        ns = [n for n in r['nums'] if n['col'] == j]
        if not ns:
            raise SystemExit(f'{path}: {w["text"]} ({w["x0"]:.1f},{w["top"]:.1f}) のマスに日が無い')
        if len(ns) == 1:
            n = ns[0]
        elif len(ns) == 2:
            # 斜線のマス: 品目名の中心に近い方の数字
            dist = sorted(((cx(w) - n['cx']) ** 2 + (cy(w) - n['cy']) ** 2, n['d'], n) for n in ns)
            if dist[1][0] < 2 * dist[0][0]:
                raise SystemExit(f'{path}: 斜線のマスの {w["text"]} がどちらの日か決まらない')
            n = dist[0][2]
        else:
            raise SystemExit(f'{path}: マスに日が {len(ns)} 個')
        y, m = b['ym']
        return f'{y}-{m:02d}-{n["d"]:02d}', len(ns) == 2

    # マスの中の語は 日の数字 (10pt) / 品目名 / 「休」(11pt) / 空いたマスの案内文 (8pt) のどれか。
    # 品目名は 7pt が普通で、2 品目のマスは 6.3pt (村椿の第2火「もやせる」「資源物」)、
    # 斜線で 2 日に分けたマスは 4.5pt。ほかの大きさ・語は例外にする
    days, rest, split, notes = {}, [], set(), []
    for w in words:
        b = block_of(w)
        if b is None:
            continue
        size = round(w['size'], 1)
        if size == 10.0 and w['text'].isdigit():
            continue
        if w['text'] in LABELS:
            if size not in (7.0, 6.3, 4.5):
                raise SystemExit(f'{path}: {w["text"]} の字の大きさ {size} が想定外')
            iso, is_split = date_of(b, w)
            if is_split != (size == 4.5):
                raise SystemExit(f'{path}: {iso} の {w["text"]} の字の大きさ {size} と斜線のマスが合わない')
            if is_split:
                split.add(iso)
            if w['text'] in days.get(iso, []):
                raise SystemExit(f'{path}: {iso} に {w["text"]} が 2 回')
            days.setdefault(iso, []).append(w['text'])
        elif w['text'] == '休' and size == 11.0:
            iso, _ = date_of(b, w)
            if iso in rest:
                raise SystemExit(f'{path}: {iso} に「休」が 2 回')
            rest.append(iso)
        elif size == 8.0:
            notes.append(w['text'])
        else:
            raise SystemExit(f'{path}: カレンダーの中に未知の語 {w["text"]} ({size}pt, {w["x0"]:.1f},{w["top"]:.1f})')

    # --- 塗り色 (読み取り 2)。マスの左上と右下の角の近くを画像で見る
    img = page.to_image(resolution=DPI).original.convert('RGB')
    k = DPI / 72

    def px(x, y):
        return img.getpixel((int(x * k), int(y * k)))

    colors = {}
    for b in blocks:
        y, m = b['ym']
        rows = b['rows']
        pitch = min(r2['top'] - r1['top'] for r1, r2 in zip(rows, rows[1:]))
        for ri, r in enumerate(rows):
            top = r['top'] - 3.2
            bottom = (rows[ri + 1]['top'] - 3.2) if ri + 1 < len(rows) else (r['top'] - 3.2 + pitch - 1.5)
            for n in r['nums']:
                if any(o is not n and o['col'] == n['col'] for o in r['nums']):
                    continue  # 斜線で分けたマスは色を見ない
                left = b['cols'][n['col']] - b['step'] / 2
                right = left + b['step']
                ul = px(left + 2.5, top + 2.5)
                lr = px(right - 2.5, bottom - 2.5)
                colors[f'{y}-{m:02d}-{n["d"]:02d}'] = [list(ul), list(lr)]

    # --- 収集日（基準日）の欄の文
    head = [w for w in words if w['text'] == '収集日（基準日）']
    if len(head) != 1:
        raise SystemExit(f'{path}: 「収集日（基準日）」が {len(head)} 個')
    h = head[0]
    col = [w for w in words if w['x0'] >= h['x0'] - 50 and h['bottom'] < w['top'] < 405
           and round(w['size'], 1) in (12.0, 16.0)]
    lines = []
    for w in sorted(col, key=lambda w: w['top']):
        if lines and abs(w['top'] - lines[-1][0]['top']) < 4:
            lines[-1].append(w)
        else:
            lines.append([w])
    rule_text = [''.join(w['text'] for w in sorted(l, key=lambda w: w['x0'])) for l in lines]

    issuer = [w['text'] for w in words if w['text'].endswith('・黒部市') and w['top'] < 120]

    json.dump({'file': path.split('/')[-1], 'issuer': issuer, 'duplicate_words': dup, 'rule_text': rule_text,
               'days': dict(sorted(days.items())), 'rest': sorted(rest), 'split': sorted(split), 'notes': notes, 'month_notes': month_notes,
               'colors': dict(sorted(colors.items()))},
              sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[1])
