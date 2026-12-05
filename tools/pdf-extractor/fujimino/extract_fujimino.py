#!/usr/bin/env python3
"""ふじみ野市 地域別収集カレンダー PDF (A3判 1 ページ・12 か月) の抽出。

使い方: extract_fujimino.py <pdf> <ja|en>
  stdout に {正典 category: [iso 日付...]} の JSON を出す。

構造 (実測 2026-11-28):
  - 1 ページに 4 列 × 3 行の月ブロック。各ブロックは横 7 列 × 縦 5 行のセル格子
    (セル 36.87 × 31.15 pt)。6 週必要な月は最終週を最終行セルの斜め分割で表す
    (例: 8 月の月曜セルに 24 日=左上三角 / 31 日=右下三角)。
  - 各セルには日付数字と品目ラベル文字列 (もやす / 容プラ / 資源物１ …) が入る。
    セル背景色も品目と 1 対 1 に対応する (CMYK 6 色)。
  - 日本語版 (ja): ラベル文字列を正とし、背景色と全セル照合して食い違えば throw。
    ラベル文字列が入らない斜め分割セルの日付だけ背景色 (三角の上下) で決める。
  - 英語版 (en): 別組版の同内容カレンダー。日付数字 + 背景色だけで抽出する
    (verify.mjs の独立照合用。ラベル文字列は読まない)。

罠: この環境の pdftotext では Adobe-Japan1 マッピング欠落で 1 文字も取れない。
テキスト層自体は健全で pdfplumber (pdfminer) では全文字が読める。「pdftotext で
読めない = 画像 PDF」ではない (docs/playbook.md の警告どおり見た目で判断しない)。

座標の決め方:
  - ブロック左端 x は縦罫線のクラスタ (32 本 = 4 ブロック × 8 辺) から取る。
  - ブロック格子上端 y は月見出し (「N月」/ 英語月名) の位置 + 実測オフセット (ja)、
    英語版は横罫線から取る (組版オフセットが日本語版とずれるため)。
検証: 各月について「その月の全日がちょうど 1 回ずつ現れる」「日付の列が実際の
曜日と一致する」を満たさなければ throw する。
"""
import sys, re, json, calendar, datetime
import pdfplumber
from collections import defaultdict, Counter

# PDF 内ラベル → 正典 category 群 (同日収集の括りは構成カテゴリへ分解する)
LABEL_MAP = {
    'もやす': ['burnable'],
    '容プラ': ['plastic'],
    '容器以外プラ': ['plastic'],
    '資源物１': ['glass_bottle', 'paper', 'cloth'],
    '資源物２': ['beverage_can', 'pet_bottle', 'paper'],
    'もやさない+有害・粗大': ['non_burnable', 'hazardous', 'oversized'],
}
LABELS = ['もやす', 'もやさない', '有害・粗大', '容プラ', '容器以外プラ', '資源物１', '資源物２']
# セルによっては「もやさない」「有害・粗大」が 1 文字ずつの断片で組まれる (実測: 11 月の
# 一部のセル)。断片の文字集合はこの範囲に限る。それ以外の未知の表記は throw する。
FRAG_CHARS = set('もやさない') | set('有害・粗大')

# セル背景色 (CMYK) → PDF 内ラベル。凡例・実セルで実測し、テキストと全セル一致を確認済み。
COLOR2LABEL = {
    (0.0, 0.35, 0.1, 0.0): 'もやす',
    (0.35, 0.0, 0.55, 0.0): 'もやさない+有害・粗大',
    (0.3, 0.3, 0.0, 0.0): '容器以外プラ',
    (0.0, 0.25, 0.9, 0.0): '容プラ',
    (0.8, 0.0, 0.0, 0.0): '資源物１',
    (0.3, 0.0, 0.0, 0.0): '資源物２',
}

CELL_W, CELL_H = 36.87, 31.15
EN_MONTHS = {name: i + 1 for i, name in enumerate(
    ['January', 'February', 'March', 'April', 'May', 'June', 'July',
     'August', 'September', 'October', 'November', 'December'])}


def tri_kind(o, cx0, cy0, cx1, cy1):
    """斜め分割セルの三角パスが左上 (=先の日付) か右下 (=後の日付) かを頂点で判定。"""
    pts = o.get('pts') or []

    def has(x, y):
        return any(abs(px - x) < 1.5 and abs(py - y) < 1.5 for px, py in pts)

    has_tl, has_br = has(cx0, cy0), has(cx1, cy1)
    if has_tl and not has_br:
        return 'upper'
    if has_br and not has_tl:
        return 'lower'
    return None


def block_origins(page):
    """縦罫線の x クラスタから 4 ブロックの左端を返す。"""
    from collections import Counter
    xs = Counter()
    for l in page.lines:
        if abs(l['x1'] - l['x0']) < 0.6 and (l['bottom'] - l['top']) > 15:
            xs[round(l['x0'], 1)] += 1
    edges = sorted(x for x, c in xs.items() if c >= 30)
    if len(edges) != 32:
        raise ValueError(f'縦罫線の辺が 32 本でない: {len(edges)} 本')
    return edges[::8]


def grid_top_en(words, gx, header_top):
    """英語版: 格子の横罫線が line として取れない (全面アウトライン化されている) ので、
    ブロック内最初の日付数字の top から格子上端を逆算する。
    数字 top と格子上端の差は英語版の組版では 10.8 pt (日本語版は 5.2 pt で別)。
    品目色セルの最上端は使わない — 1 月のように第 1 週に収集が無い月では 1 行ずれる。"""
    cand = [w['top'] for w in words
            if re.fullmatch(r'\d{1,2}', w['text'])
            and gx - 2 <= w['x0'] < gx + CELL_W * 7
            and header_top + 25 < w['top'] < header_top + 70]
    if not cand:
        raise ValueError('英語版: 格子上端を決める日付数字が見つからない')
    return min(cand) - 10.8


def extract(path, mode):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise ValueError(f'ページ数が 1 でない: {len(pdf.pages)}')
    page = pdf.pages[0]
    words = page.extract_words()
    origins = block_origins(page)

    heads = []  # (month, header_word)
    for w in words:
        if mode == 'ja':
            m = re.fullmatch(r'(\d{1,2})月', w['text'])
            if m:
                heads.append((int(m.group(1)), w))
        else:
            if w['text'] in EN_MONTHS and w['top'] > 100:
                heads.append((EN_MONTHS[w['text']], w))
    if len(heads) != 12:
        raise ValueError(f'月見出しが 12 個でない: {len(heads)} 個')

    fills = [o for kind in ('rects', 'curves') for o in getattr(page, kind)
             if o.get('non_stroking_color') in COLOR2LABEL]
    curves = [o for o in page.curves if o.get('non_stroking_color') in COLOR2LABEL]

    blocks = {}
    for month, hw in heads:
        hcenter = (hw['x0'] + hw['x1']) / 2
        gx = min(origins, key=lambda o: abs((o + CELL_W * 3.5) - hcenter))
        gy = hw['top'] + 38.1 if mode == 'ja' else grid_top_en(words, gx, hw['top'])
        blocks[month] = (gx, gy)

    events = defaultdict(list)  # iso -> [label]
    for month, (gx, gy) in blocks.items():
        year = 2026 if month >= 4 else 2027
        ndays = calendar.monthrange(year, month)[1]
        bw = [w for w in words
              if gx - 2 <= w['x0'] < gx + CELL_W * 7 + 2
              and gy - 2 <= w['top'] < gy + CELL_H * 5 + 6]
        dates, labels = {}, defaultdict(list)
        frags, rest_cells = defaultdict(list), set()
        for w in bw:
            col = int(((w['x0'] + w['x1']) / 2 - gx) // CELL_W)
            if not 0 <= col <= 6:
                continue
            rel = w['top'] - gy
            row = int(rel // CELL_H)
            if re.fullmatch(r'\d{1,2}', w['text']):
                # 斜め分割セルの後の日付は最終行セルの下半分に小さく入る
                if rel - row * CELL_H > 10 and int(w['text']) >= 29:
                    row = 5
                dates.setdefault((row, col), []).append(int(w['text']))
            elif mode == 'ja':
                if w['text'] in LABELS:
                    labels[(row, col)].append(w['text'])
                elif rel >= CELL_H * 5:
                    pass  # 格子の下の脚注 (納期限のお知らせ等) はセル内容ではない
                elif len(w['text']) == 1 and w['text'] in FRAG_CHARS:
                    frags[(row, col)].append(w['text'])
                elif w['text'] == '休':
                    rest_cells.add((row, col))  # 収集なしの印 (年末年始のセル)
                else:
                    raise ValueError(
                        f'{year}-{month}: 未対応の表記 "{w["text"]}" (row {row}, col {col})')
        # 1 文字ずつ組まれたラベル断片を、文字の多重集合が一致するラベルへ戻す
        for cell, chars in frags.items():
            cnt = Counter(chars)
            for lab in ('もやさない', '有害・粗大'):
                need = Counter(lab)
                if all(cnt[ch] >= n for ch, n in need.items()):
                    labels[cell].append(lab)
                    cnt.subtract(need)
            if any(cnt.values()):
                raise ValueError(f'{year}-{month}: ラベル断片が余る {dict(cnt)} (cell {cell})')

        seen = {}
        for (row, col), ds in dates.items():
            for d in ds:
                if d in seen:
                    raise ValueError(f'{year}-{month}: {d} 日が重複')
                seen[d] = (row, col)
                if col != (datetime.date(year, month, d).weekday() + 1) % 7:
                    raise ValueError(f'{year}-{month}-{d}: 列 {col} が実際の曜日と合わない')
        missing = [d for d in range(1, ndays + 1) if d not in seen]
        if missing:
            raise ValueError(f'{year}-{month}: 日付が欠けている {missing}')

        for (row, col), ds in dates.items():
            crow = min(row, 4)
            cx0, cy0 = gx + col * CELL_W, gy + crow * CELL_H
            cx1, cy1 = cx0 + CELL_W, cy0 + CELL_H
            cellfills = [o for o in fills
                         if o['x0'] >= cx0 - 1 and o['x1'] <= cx1 + 1
                         and o['top'] >= cy0 - 1 and o['bottom'] <= cy1 + 1]
            tris = [o for o in cellfills if o in curves and tri_kind(o, cx0, cy0, cx1, cy1)]
            is_split = len(tris) >= 2
            for d in ds:
                iso = f'{year:04d}-{month:02d}-{d:02d}'
                textlab = []
                if mode == 'ja':
                    ll = list(labels.get((row, col), []))
                    if 'もやさない' in ll and '有害・粗大' in ll:
                        textlab.append('もやさない+有害・粗大')
                        ll.remove('もやさない')
                        ll.remove('有害・粗大')
                    textlab.extend(ll)
                if is_split:
                    want = 'upper' if row <= 4 else 'lower'
                    colorlab = [COLOR2LABEL[o['non_stroking_color']]
                                for o in tris if tri_kind(o, cx0, cy0, cx1, cy1) == want]
                else:
                    colorlab = [COLOR2LABEL[c]
                                for c in {o['non_stroking_color'] for o in cellfills}]
                if textlab and colorlab and set(textlab) != set(colorlab):
                    raise ValueError(f'{iso}: ラベル {textlab} と背景色 {colorlab} が食い違う')
                if (row, col) in rest_cells and (textlab or colorlab):
                    raise ValueError(f'{iso}: 「休」の印があるのに収集ラベルがある')
                final = textlab if textlab else colorlab
                for lab in final:
                    events[iso].append(lab)

    by_cat = defaultdict(list)
    for iso, labs in events.items():
        for lab in labs:
            for cat in LABEL_MAP[lab]:
                by_cat[cat].append(iso)
    return {c: sorted(set(v)) for c, v in by_cat.items()}


if __name__ == '__main__':
    path, mode = sys.argv[1], sys.argv[2]
    if mode not in ('ja', 'en'):
        raise ValueError('mode は ja|en')
    print(json.dumps(extract(path, mode), ensure_ascii=False, indent=1))
