#!/usr/bin/env python3 -I
"""佐渡市 令和8年度ごみ収集カレンダー PDF (地区ごとに 1 本) を 2 通りに読む。

  方法 A (色): 日のマスの中の色の帯 (塗りの矩形) の色 → 品目
  方法 B (字): 日のマスの中の文字 (テキスト層) → 品目

マス → 日付は、月の枠 (357×249pt の矩形) を 7 列 × 5 行に割り、暦の計算で決める
(刷ってある日の数字は別に読んで、計算と合うことを確かめるだけに使う)。
6 週目に当たる日 (23/30・24/31 の斜線マス) は 5 行目のマスを共有するので、
マスの中身を split として別に書き出し、resolve_split.py で人が読んだ注記に従って割り当てる。

使い方: parse_cal.py <PDF のディレクトリ> <出力 json>
PR の course-*.yaml・生成器・作者の書き起こしは読まない。
"""
import sys, os, json, datetime, collections, re
import pdfplumber

PDFDIR, OUT = sys.argv[1], sys.argv[2]

# 色の帯 → 品目。全 PDF の「色 × 帯の上の字」の集計 (color_text) で確かめる。
PALETTE = {
    'burn': (0.909, 0.221, 0.05),      # 赤
    'nonburn': (0.189, 0.443, 0.724),  # 青
    'sodai': (1.0, 0.935, 0.152),      # 黄 (粗大)
    'hakka': (0.907, 0.606, 0.739),    # 桃 (発火)
    'can': (0.243, 0.701, 0.439),      # 緑 (空缶空びん)
    'pet': (0.574, 0.026, 0.515),      # 紫
    'pla': (0.901, 0.902, 0.903),      # 灰 (廃プラ)
    'paper': (0.966, 0.678, 0.234),    # 橙 (古紙)
}
# 品目ではない塗り (枠・曜日の見出し・年末年始の帯・白)
IGNORE = [(1.0, 1.0, 1.0), (1.0, 0.984, 0.779), (0.135, 0.094, 0.082), (1.0, 0.977, 0.692)]


def near(c, d, tol=0.02):
    return len(c) == len(d) and all(abs(a - b) <= tol for a, b in zip(c, d))


def color_cat(c):
    for k, v in PALETTE.items():
        if near(c, v):
            return k
    return None


def text_cats(s):
    """マスの中の字 (行順に連結) → 品目の集合と、品目名でも数字でもない残り。"""
    cats = set()
    t = s
    for pat, cat in [('燃やさない', 'nonburn'), ('燃やす', 'burn'), ('廃プラ', 'pla'),
                     ('空缶空びん', 'can'), ('缶びん', 'can'), ('ペットボトル', 'pet'), ('古紙', 'paper'),
                     ('粗大', 'sodai'), ('発火', 'hakka')]:
        if pat in t:
            cats.add(cat)
            t = t.replace(pat, '')
    return cats, t


def month_list():
    return [(2026, m) for m in range(4, 13)] + [(2027, m) for m in (1, 2, 3)]


def parse(path):
    pg = pdfplumber.open(path).pages[0]
    res = {'file': os.path.basename(path), 'problems': []}
    # 表題 (地区名と地区の範囲) と凡例の字はそのまま残す
    words = pg.extract_words()
    res['header_words'] = [[round(w['x0']), round(w['top']), w['text']] for w in words if w['top'] < 335]
    # 月の枠
    frames = {}
    for r in pg.rects:
        w, h = r['x1'] - r['x0'], r['bottom'] - r['top']
        if abs(w - 357.2) < 1.5 and abs(h - 249.4) < 1.5:
            frames[(round(r['top'] / 5), round(r['x0'] / 5))] = (r['x0'], r['top'], r['x1'], r['bottom'])
    fr = sorted(frames.values(), key=lambda f: (round(f[1]), f[0]))
    if len(fr) != 12:
        res['problems'].append(f'月の枠が {len(fr)} 個')
        return res
    # 文字 (同じ位置の重ね刷りは 1 つに)
    seen, chars = set(), []
    for c in pg.chars:
        k = (c['text'], round(c['x0']), round(c['top']))
        if k in seen:
            continue
        seen.add(k)
        chars.append(c)
    cal_color, cal_text = {}, {}
    splits = []
    color_text = collections.Counter()
    leftovers = []
    for (y, m), (fx0, fy0, fx1, fy1) in zip(month_list(), fr):
        # 月の見出しの数字が枠の順 (4,5,…,3) と合うこと
        head = ''.join(c['text'] for c in sorted(chars, key=lambda c: c['x0'])
                       if fx0 <= c['x0'] < fx0 + 45 and fy0 - 32 < c['top'] < fy0 - 5 and c['size'] > 20)
        head = head.translate(str.maketrans('０１２３４５６７８９', '0123456789'))
        if head.rstrip('月') != str(m):
            res['problems'].append(f'{m}月の枠の見出しが「{head}」')
        cw = (fx1 - fx0) / 7
        top0 = fy0 + 22.7           # 曜日の見出しの下
        rh = (fy1 - top0) / 5
        first = datetime.date(y, m, 1)
        off = (first.weekday() + 1) % 7   # 日曜始まりの列
        ndays = ((datetime.date(y + (m == 12), m % 12 + 1, 1)) - first).days
        cell_days = collections.defaultdict(list)
        for d in range(1, ndays + 1):
            i = off + d - 1
            row, col = divmod(i, 7)
            if row >= 5:
                row = 4          # 6 週目は 5 行目のマスを斜線で分ける
            cell_days[(row, col)].append(d)

        def cell_of(cx, cy):
            if not (fx0 <= cx <= fx1 and top0 <= cy <= fy1):
                return None
            return (min(4, int((cy - top0) / rh)), min(6, int((cx - fx0) / cw)))

        cell_rects = collections.defaultdict(list)
        for r in pg.rects:
            if not r['fill']:
                continue
            col = r['non_stroking_color']
            if not isinstance(col, (tuple, list)) or len(col) != 3:
                continue
            if any(near(col, ig) for ig in IGNORE):
                continue
            w, h = r['x1'] - r['x0'], r['bottom'] - r['top']
            if w > cw * 1.1 or h > rh:
                continue
            cell = cell_of((r['x0'] + r['x1']) / 2, (r['top'] + r['bottom']) / 2)
            if cell is None:
                continue
            cat = color_cat(col)
            if cat is None:
                res['problems'].append(f'{m}月 マス{cell} 未知の色 {tuple(round(v, 3) for v in col)}')
                continue
            cell_rects[cell].append((cat, r))
        cell_chars = collections.defaultdict(list)
        for c in chars:
            cell = cell_of((c['x0'] + c['x1']) / 2, (c['top'] + c['bottom']) / 2)
            if cell is not None:
                cell_chars[cell].append(c)
        for row in range(5):
            for col in range(7):
                cell = (row, col)
                days = cell_days.get(cell, [])
                cs = sorted(cell_chars.get(cell, []), key=lambda c: (round(c['top'] / 4), c['x0']))
                # 日の数字 (大きさ 15.6 前後、マスの上端)
                nums = [c for c in cs if c['text'].isdigit() and c['size'] > 10]
                body = [c for c in cs if c not in nums]
                numtxt = ''.join(c['text'] for c in sorted(nums, key=lambda c: (round(c['top'] / 8), c['x0'])))
                txt = ''.join(c['text'] for c in body if not c['text'].isspace())
                tcats, rest = text_cats(txt)
                ccats = set(cat for cat, _ in cell_rects.get(cell, []))
                # 帯の色と、その帯の上の字の対応を数える
                for cat, r in cell_rects.get(cell, []):
                    t = ''.join(c['text'] for c in body
                                if r['x0'] - 1 <= (c['x0'] + c['x1']) / 2 <= r['x1'] + 1
                                and r['top'] - 1 <= (c['top'] + c['bottom']) / 2 <= r['bottom'] + 1)
                    color_text[f'{cat}\t{t}'] += 1
                if rest:
                    leftovers.append([f'{y}-{m:02d}', row, col, days, rest])
                if not days:
                    if ccats or tcats:
                        res['problems'].append(f'{m}月 月の外のマス{cell} に品目 色={sorted(ccats)} 字={sorted(tcats)} 「{txt}」')
                    continue
                if len(days) == 1:
                    if numtxt != str(days[0]):
                        res['problems'].append(f'{m}月 マス{cell} の数字「{numtxt}」≠ {days[0]}')
                    key = f'{y}-{m:02d}-{days[0]:02d}'
                    cal_color[key] = sorted(ccats)
                    cal_text[key] = sorted(tcats)
                else:
                    if numtxt != ''.join(str(d) for d in days):
                        res['problems'].append(f'{m}月 斜線マス{cell} の数字「{numtxt}」≠ {days}')
                    splits.append({
                        'month': f'{y}-{m:02d}', 'days': days, 'cell': [row, col],
                        'box': [round(fx0 + col * cw, 1), round(top0 + row * rh, 1)],
                        'rects': [[cat, round(r['x0'] - fx0 - col * cw, 1), round(r['top'] - top0 - row * rh, 1),
                                   round(r['x1'] - fx0 - col * cw, 1), round(r['bottom'] - top0 - row * rh, 1)]
                                  for cat, r in cell_rects.get(cell, [])],
                        'nums': [[c['text'], round(c['x0'] - fx0 - col * cw, 1), round(c['top'] - top0 - row * rh, 1)] for c in nums],
                        'text': txt, 'text_cats': sorted(tcats), 'color_cats': sorted(ccats),
                    })
        # 枠の下の注記 (※…)
    notes = []
    for w in words:
        if '※' in w['text'] and w['top'] > 335:
            notes.append([round(w['x0']), round(w['top']), w['text']])
    res.update(cal_color=cal_color, cal_text=cal_text, splits=splits, notes=notes,
               color_text=dict(color_text), leftovers=leftovers)
    return res


out = {}
for f in sorted(os.listdir(PDFDIR)):
    if f.endswith('.pdf'):
        out[f] = parse(os.path.join(PDFDIR, f))
json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=0)

# 集計
ct = collections.Counter()
nd = 0
for f, r in out.items():
    for p in r['problems']:
        print('PROBLEM', f, p)
    if 'cal_color' not in r:
        continue
    for k, v in r['color_text'].items():
        ct[k] += v
    for d in r['cal_color']:
        if r['cal_color'][d] != r['cal_text'][d]:
            nd += 1
            print('色≠字', f, d, r['cal_color'][d], r['cal_text'][d])
    print(f, '単独マスの日', len(r['cal_color']), '収集日', sum(1 for v in r['cal_color'].values() if v),
          '斜線マス', len(r['splits']), '注記', [n[2] for n in r['notes']])
print('色と字の食い違い (単独マス):', nd)
print('--- 色 × 帯の上の字')
for k, v in sorted(ct.items()):
    print(v, k)
lo = collections.Counter()
for f, r in out.items():
    for l in r.get('leftovers', []):
        lo[l[4]] += 1
print('--- 品目名でない字')
for k, v in lo.most_common():
    print(v, k)
