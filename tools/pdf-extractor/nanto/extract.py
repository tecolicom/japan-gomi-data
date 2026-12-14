"""南砺市: 地域別「家庭ごみ収集カレンダー」PDF の月別グリッドから、日付ごとのセル文字列を取り出す。

PDF は画像ではなく、フォント (埋め込みなし) で文字が入っている。pdfplumber は自前の CMap で
文字を引けるので、日付の数字と、その下に印刷された品目記号 (「資１」「A/Cプラ」など) を
座標で対応づけられる。

読み方:
  1. 「日 月 火 水 木 金 土」の見出し (1 文字ずつの語) を y でまとめ、x 順に 7 個ずつ区切ると
     1 か月分の枠になる。見出しの行を上から、枠を左から数えた順が 4 月〜翌 3 月。
  2. 枠の中の 1〜2 桁の数字 (日付) を拾い、その月の日付にする。
  3. 枠の中の数字以外の語 (品目記号・祝日名・「収集休み」・「センター営業」など) は、
     同じ列で真上にある日付のセルに入れる。
  4. 日付の数字の中心を含む塗りつぶし (幅 60pt 未満の矩形) の色を、その日のセルの色とする。
     燃えるごみの曜日の組や、井口地域の品目はセルの色で表されている。
出力 (標準出力, JSON): { "<pdf>": { "days": { "YYYY-MM-DD": ["語", ...] }, "colors": { "YYYY-MM-DD": "r,g,b" | null } } }

ほかの使い方:
  extract.py --fukumitsu-tables <pdf>  福光地域の下の 2 つの表 (不燃・資源の日付) を読む
  extract.py --text <pdf> ...          ページの文字 (NFKC) を返す。地区名の照合に使う
"""
import json
import sys
import calendar
import re
import unicodedata
import pdfplumber

WD = '日月火水木金土'
DIGITS = re.compile(r'^\d{1,2}$')


def months(start_year):
    out = []
    for i in range(12):
        m = 4 + i
        y = start_year + (m - 1) // 12
        out.append((y, (m - 1) % 12 + 1))
    return out


def blocks_of(words):
    """見出し語から 1 か月分の枠を作る: [{xs: [7 個の列中心], x0, x1, top}]"""
    heads = [w for w in words if w['text'] in WD and len(w['text']) == 1]
    rows = {}
    for w in heads:
        key = round(w['top'] / 3)  # 同じ行の揺れを吸収する
        rows.setdefault(key, []).append(w)
    out = []
    for key in sorted(rows):
        ws = sorted(rows[key], key=lambda w: w['x0'])
        if len(ws) < 7 or len(ws) % 7:
            continue
        for i in range(0, len(ws), 7):
            seq = ws[i:i + 7]
            if ''.join(w['text'] for w in seq) != WD:
                raise SystemExit(f'見出しの並びが曜日順でない: {"".join(w["text"] for w in seq)}')
            xs = [(w['x0'] + w['x1']) / 2 for w in seq]
            step = (xs[-1] - xs[0]) / 6
            out.append({'xs': xs, 'x0': xs[0] - step / 2, 'x1': xs[-1] + step / 2,
                        'top': min(w['top'] for w in seq), 'bottom': max(w['bottom'] for w in seq)})
    # 上の行から、同じ行は左から
    out.sort(key=lambda b: (round(b['top']), b['x0']))
    return out


def extract(path, start_year=2026):
    with pdfplumber.open(path) as pdf:
        if len(pdf.pages) != 1:
            raise SystemExit(f'{path}: 1 ページの想定 (実際 {len(pdf.pages)})')
        page = pdf.pages[0]
        words = page.extract_words(extra_attrs=['size'])
        blocks = blocks_of(words)
        if len(blocks) != 12:
            raise SystemExit(f'{path}: 月の枠が 12 個でない ({len(blocks)})')
        # 枠の下端 = 同じ列で次に来る枠の見出しの上端 (無ければページ下端)
        # 最下段の枠は、上の段と同じ高さで打ち切る (福光は枠の下に別の表がある)
        tops = sorted({round(b['top']) for b in blocks})
        tops = [t for i, t in enumerate(tops) if i == 0 or t - tops[i - 1] > 10]
        pitch = min(b - a for a, b in zip(tops, tops[1:])) if len(tops) > 1 else page.height
        for b in blocks:
            below = [c['top'] for c in blocks if c['top'] > b['bottom'] + 5 and abs(c['x0'] - b['x0']) < 20]
            b['limit'] = min(below) - 40 if below else min(page.height, b['top'] + pitch - 40)
        # 塗りつぶした矩形 (白以外)。日付のセルの色を読むのに使う
        fills = [r for r in page.rects if r.get('fill') and tuple(round(c, 3) for c in (r.get('non_stroking_color') or ())) != (1.0, 1.0, 1.0)
                 and r['width'] < 60]
        days = {}
        colors = {}
        for (y, m), b in zip(months(start_year), blocks):
            ndays = calendar.monthrange(y, m)[1]
            step = (b['xs'][-1] - b['xs'][0]) / 6
            # セル 1 個より幅の広い語 (枠の下の見出しなど) はセルの中身ではない
            inb = [w for w in words if b['x0'] - 4 <= (w['x0'] + w['x1']) / 2 <= b['x1'] + 4
                   and b['bottom'] < w['top'] < b['limit'] and w['x1'] - w['x0'] < step * 1.2]
            col = lambda w: min(range(7), key=lambda i: abs((w['x0'] + w['x1']) / 2 - b['xs'][i]))
            nums = []
            for w in inb:
                if DIGITS.match(w['text']):
                    d = int(w['text'])
                    if not 1 <= d <= ndays:
                        raise SystemExit(f'{path} {y}-{m}: 範囲外の日付 {d}')
                    wd = (calendar.weekday(y, m, d) + 1) % 7  # 日=0
                    if col(w) != wd:
                        raise SystemExit(f'{path} {y}-{m}-{d}: 列 {col(w)} と曜日 {wd} が合わない')
                    nums.append((w, d))
            got = sorted(d for _, d in nums)
            if got != list(range(1, ndays + 1)):
                raise SystemExit(f'{path} {y}-{m}: 日付が揃わない {got}')
            for n, d in nums:
                key = f'{y:04d}-{m:02d}-{d:02d}'
                days[key] = []
                cx, cy = (n['x0'] + n['x1']) / 2, (n['top'] + n['bottom']) / 2
                hit = sorted({','.join(f'{c:.3f}' for c in r['non_stroking_color']) for r in fills
                              if r['x0'] <= cx <= r['x1'] and r['top'] <= cy <= r['bottom']})
                if len(hit) > 1:
                    raise SystemExit(f'{path} {key}: 日付のセルに色が 2 つ以上 {hit}')
                colors[key] = hit[0] if hit else None
            # 最下段のセルより下 (注記・持ち込みの案内) は枠の外
            last = max(n['top'] for n, _ in nums) + 30
            for w in sorted((w for w in inb if not DIGITS.match(w['text']) and w['top'] < last),
                            key=lambda w: (w['top'], w['x0'])):
                c = col(w)
                above = [(n, d) for n, d in nums if col(n) == c and n['top'] < w['top']]
                if not above:
                    raise SystemExit(f'{path} {y}-{m}: 日付の無い所に語 "{w["text"]}"')
                n, d = max(above, key=lambda t: t[0]['top'])
                if w['top'] - n['top'] > 32:
                    raise SystemExit(f'{path} {y}-{m}-{d}: 日付から離れすぎた語 "{w["text"]}"')
                days[f'{y:04d}-{m:02d}-{d:02d}'].append(w['text'])
        return {'days': dict(sorted(days.items())), 'colors': dict(sorted(colors.items()))}


WDJ = {'月': 0, '火': 1, '水': 2, '木': 3, '金': 4}
WDE = ['MO', 'TU', 'WE', 'TH', 'FR']


def fukumitsu_tables(path, start_year=2026):
    """福光地域のカレンダーの下にある 2 つの表 (燃えないごみと資源ごみの収集日) を読む。

    表は月ごとの実日付を並べ、祝日などで動かした日 (振替) を赤文字で刷る。
      「収集日が違う地区」: 月曜の組から金曜の組へ 5 組。各組は 2 行で、上の行が
        「資源、紙容器、プラ」(月ごとに 2 日)、下の行が「燃えないごみ」(月ごとに 1 日)。
      「収集日が同じ地区」: 「第N X曜 (不燃・資源・紙容器・プラ|プラのみ)」の行が 20 行。
    行の中身 (数字の並び) は、テキスト行と語の座標の両方で読んで一致を確かめる。
    赤文字でない日付は、その行の曜日であることを確かめる (赤文字の振替は曜日が違ってよい)。
    """
    with pdfplumber.open(path) as pdf:
        page = pdf.pages[0]
        text = page.extract_text()
        words = page.extract_words(extra_attrs=['non_stroking_color'])
    norm = lambda t: unicodedata.normalize('NFKC', t).strip()
    lines = [norm(l) for l in text.split('\n')]
    ms = months(start_year)

    # 座標で数字の行を作る (表の見出し「4月」より下)
    heads = sorted(w['top'] for w in words if norm(w['text']) == '4月')
    if len(heads) != 2:
        raise SystemExit(f'{path}: 表の見出し「4月」が 2 つでない ({len(heads)})')
    rows = []
    for w in sorted((w for w in words if w['top'] > heads[0] + 5 and norm(w['text']).isdigit()),
                    key=lambda w: (w['top'], w['x0'])):
        if rows and abs(rows[-1][0] - w['top']) < 3:
            rows[-1][1].append(w)
        else:
            rows.append([w['top'], [w]])
    red = lambda w: (lambda c: c[0] > 0.7 and c[1] < 0.3)(w['non_stroking_color'] or (0, 0, 0))
    prow = [[(int(norm(w['text'])), red(w)) for w in sorted(ws, key=lambda w: w['x0'])] for _, ws in rows]
    top_rows = [r for (t, _), r in zip(rows, prow) if t < heads[1]]
    bottom_rows = [r for (t, _), r in zip(rows, prow) if t > heads[1]]

    def iso(i, d, wd, is_red, where):
        y, m = ms[i]
        if not 1 <= d <= calendar.monthrange(y, m)[1]:
            raise SystemExit(f'{path}: 範囲外の日付 {y}-{m}-{d} ({where})')
        if calendar.weekday(y, m, d) != wd and not is_red:
            raise SystemExit(f'{path}: {y}-{m}-{d} は{WDE[wd]}でなく、赤文字 (振替) でもない ({where})')
        return {'date': f'{y:04d}-{m:02d}-{d:02d}', 'red': is_red}

    # テキスト行でも同じ数字の並びになるか
    th = [i for i, l in enumerate(lines) if l.startswith('収集地区 収集日 収集区分')]
    if len(th) != 2:
        raise SystemExit(f'{path}: 表の見出し行が 2 つでない ({len(th)})')
    tnum = [[int(x) for x in l.split()] for l in lines[th[0] + 1:th[1]] if l and re.fullmatch(r'[\d ]+', l)]
    if tnum != [[d for d, _ in r] for r in top_rows]:
        raise SystemExit(f'{path}: 「収集日が違う地区」の数字がテキストと座標で合わない')
    if [len(r) for r in top_rows] != [24, 12] * 5:
        raise SystemExit(f'{path}: 「収集日が違う地区」の表の形が想定外 {[len(r) for r in top_rows]}')
    diff = {}
    for k in range(5):
        res, nb = top_rows[2 * k], top_rows[2 * k + 1]
        diff[WDE[k]] = {
            'res': [iso(i // 2, d, k, r, f'違う地区 {WDE[k]} 資源') for i, (d, r) in enumerate(res)],
            'nb': [iso(i, d, k, r, f'違う地区 {WDE[k]} 燃えない') for i, (d, r) in enumerate(nb)],
        }

    pat = re.compile(r'第([1-4])(月|火|水|木|金)曜 (不燃・資源・紙容器・プラ|プラのみ) ((?:\d+ ?){12})$')
    labels = [pat.search(l) for l in lines[th[1] + 1:]]
    labels = [m for m in labels if m]
    if len(labels) != 20 or len(bottom_rows) != 20:
        raise SystemExit(f'{path}: 「収集日が同じ地区」の行が 20 でない (ラベル {len(labels)} / 座標 {len(bottom_rows)})')
    same = {}
    for m, row in zip(labels, bottom_rows):
        n, wd, kind = int(m.group(1)), WDJ[m.group(2)], m.group(3)
        if [int(x) for x in m.group(4).split()] != [d for d, _ in row]:
            raise SystemExit(f'{path}: 第{n}{m.group(2)}曜 {kind} の数字がテキストと座標で合わない')
        key = f'{"s1" if n in (1, 3) else "s2"}-{WDE[wd]}'
        slot = same.setdefault(key, {})
        name = 'main' if kind.startswith('不燃') else 'pla'
        if name in slot:
            raise SystemExit(f'{path}: {key} {kind} の行が 2 つある')
        slot[name] = {'nth': n, 'dates': [iso(i, d, wd, r, f'同じ地区 {key} {kind}') for i, (d, r) in enumerate(row)]}
    if len(same) != 10 or any(len(v) != 2 for v in same.values()):
        raise SystemExit(f'{path}: 「収集日が同じ地区」の表が 10 組そろわない {sorted(same)}')
    order = [f'{"s1" if int(m.group(1)) in (1, 3) else "s2"}-{WDE[WDJ[m.group(2)]]}' for m in labels[::2]]
    return {'diff': diff, 'same': same, 'same_order': order}


if __name__ == '__main__':
    if sys.argv[1] == '--fukumitsu-tables':
        print(json.dumps(fukumitsu_tables(sys.argv[2]), ensure_ascii=False, indent=1))
    elif sys.argv[1] == '--text':
        out = {}
        for p in sys.argv[2:]:
            with pdfplumber.open(p) as pdf:
                out[p] = unicodedata.normalize('NFKC', '\n'.join(pg.extract_text() or '' for pg in pdf.pages))
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        print(json.dumps({p: extract(p) for p in sys.argv[1:]}, ensure_ascii=False, indent=1))
