# 滑川市の地区別カレンダー PDF を読む。
#
# PDF は 1 ページで、12 か月の暦が 1 枚の画像 (1112×1573 px。滑川東・浜加積・早月加積は 1146×1622 px) になっている。
# 見出しの収集区分表・地区名・町内会の一覧・欄外の案内は文字 (テキスト層) で、暦だけが画像。
# 暦のマスには、収集日に色付きの札 (可燃=桃・不燃=灰・資源1=水色・資源2=黄) があり、
# 休みの日は札の代わりに赤い字で「収集しません」と書いてある。月の下に赤い字の注記 (※…) がある。
#
# ここでは文字を読まない (画像の中の字は OCR しない)。読むのは次だけ:
#   - 罫線から 12 か月の枠と、各月のマス (7 列 × 行) を復元する
#   - マスごとに、上部 (日の数字) にインクがあるか、下部に各色の札があるか、赤い字があるか
#   - 各月の枠の直下に赤い字 (注記) があるか
# 5 行しかない月で 6 週あるとき、最後の行の左のマスには「23/30」のように 2 日分が入る。
# 日付は暦から計算して当てる (月の並びは 4〜3 月、列は日〜土)。数字のあるマスが暦と合うことは
# build.mjs が確かめる (月の取り違え・年の取り違えを捕まえる)。
#
# テキスト層からは、収集区分表の文・地区名・町内会の一覧をそのまま出す (解釈は build.mjs)。
#
# 使い方: <python> calendar.py <pdf> [<pdf> ...]  → 標準出力に JSON
import json
import sys

import numpy as np
import pdfplumber
from PIL import Image

# 札の色 (2026_yama.pdf の画像で最も多い画素値)。各画素は最も近い色 1 つに割り当てる
REF = {
    'burnable': (228, 145, 181),
    'non_burnable': (211, 211, 211),
    'resource1': (207, 229, 234),
    'resource2': (236, 234, 150),
}
NEAR = 8           # 参照色からの距離 (各成分の差の最大) がこれ以下なら、その色の画素。札の塗りはほぼ一様 (±3)
# 9 地区の全マスで測った値 (2026-12-14): 札の色の画素数は 0〜99 か 300 以上で、間は空いている。
BOX_MIN = 300      # これ以上なら札がある (札 1 枚の塗りは文字を除いて 300〜800 px)
BOX_AMBIG = 100    # BOX_AMBIG 以上 BOX_MIN 未満は曖昧として止める
# 赤い画素: 桃色の札の縁のにじみで 0〜25、日曜の「23/30」のような 2 日分のマスの下の赤い数字で 40〜80、
# 「収集しません」で 140〜190。
RED_TEXT = 100     # これ以上なら「収集しません」
RED_NOISE = 30     # これ未満は札の縁のにじみ。間 (30〜99) は 'mid' として出し、build.mjs が 2 日分のマスの日曜に限って許す
INK_MIN = 15       # 日の数字のインク (空のマスは 0〜9、数字のあるマスは 20 以上)


def flatten(page):
    # 暦は全面の画像 1 枚 (地区によって 1112×1573 か 1146×1622)。ほかは QR コードなどの小さい画像
    imgs = [im for im in page.images if im['srcsize'][0] >= 1000]
    if len(imgs) != 1:
        raise SystemExit(f'暦の画像 (幅 1000 px 以上) が {len(imgs)} 枚')
    stream = imgs[0]['stream']
    raw = stream.get_data()
    w, h = imgs[0]['srcsize']
    rgb = Image.frombytes('RGB', (w, h), raw)
    smask = stream['SMask'].resolve() if 'SMask' in stream else None
    if smask is None:
        raise SystemExit('暦の画像に透過マスクが無い (想定と違う)')
    mask = Image.frombytes('L', (w, h), smask.get_data())
    bg = Image.new('RGB', (w, h), (255, 255, 255))
    bg.paste(rgb, mask=mask)
    return np.asarray(bg).astype(int)


def runs(idx):
    out = []
    for v in idx:
        if out and v == out[-1][1] + 1:
            out[-1][1] = v
        else:
            out.append([v, v])
    return out


def reddish(a):
    # 赤い字 (中心は約 (215,20,40)) は細く、縁がにじむので、色相で拾う
    return (a[..., 0] > 150) & (a[..., 1] < 120) & (a[..., 2] < 120)


def near(a, ref):
    return (np.abs(a - np.array(ref)).max(axis=2) <= NEAR)


def read_calendar(a):
    H, W = a.shape[:2]
    sc = W / 1112                       # 寸法は 1112 px 幅の画像で測った値を基準にする
    dark = a.sum(axis=2) < 300
    # 縦の太線 (月の枠の左右) を探す: 高さの 1/3 以上が黒い列
    vcols = [x for x in range(W) if dark[:, x].mean() > 0.33]
    vr = runs(vcols)
    # 枠の左右端は 3 組 (左・中・右の月)。枠の幅は約 300 px で、内側に 6 本の縦線が 1/7 ずつの間隔で並ぶ。
    # 隣の月の縦線どうしも約 300 px 離れていることがあるので、内側の 6 本がそろう組だけを枠とする
    # (枠の中に別の縦の線が混じる地区もあるので、6 本の位置にそれぞれ線があればよい)
    mids = [(s + e) / 2 for s, e in vr]
    blocks_x = []
    for s, e in vr:
        for s2, e2 in vr:
            w = s2 - s
            if not (290 * sc <= w <= 310 * sc):
                continue
            inner = [m for m in mids if s + 5 < m < s2 - 5]
            want = [s + w * k / 7 for k in range(1, 7)]
            if all(any(abs(m - t) < 4 * sc for m in inner) for t in want):
                if not any(b[0] <= s < b[1] for b in blocks_x):
                    blocks_x.append((s, e2 + 1))
    if len(blocks_x) != 3:
        raise SystemExit(f'月の枠の列が {len(blocks_x)} 組 ({vr})')

    months = []
    for bi, (xl, xr) in enumerate(blocks_x):
        frac = dark[:, xl:xr].mean(axis=1)
        hl = runs([y for y in range(H) if frac[y] > 0.6])
        # 枠の上端は、そのすぐ下 (14〜18 px) に曜日の帯の下端の線がある線。
        # 枠の下端は、次の枠の上端より前にある最後の線
        tops = [i for i, r in enumerate(hl)
                if any(13 * sc <= r2[0] - r[1] <= 19 * sc for r2 in hl)]
        if len(tops) != 4:
            raise SystemExit(f'列 {bi}: 枠の上端が {len(tops)} 本 ({hl})')
        for k in range(4):
            ti = tops[k]
            nxt = tops[k + 1] if k < 3 else len(hl)
            hi = ti + 1
            if not (13 * sc <= hl[hi][0] - hl[ti][1] <= 19 * sc):
                raise SystemExit(f'列 {bi} 段 {k}: 曜日の帯の下端が無い')
            bot = hl[nxt - 1]
            inner = hl[hi + 1: nxt - 1]
            yh = hl[hi][1] + 1              # 曜日の帯の下端
            yb = bot[0]                     # 枠の下端
            # 行の高さは約 48.4 px。行数は高さから決め、検出した細線が区切りに合うことを確かめる
            n = round((yb - yh) / (48.4 * sc))
            if n not in (5, 6):
                raise SystemExit(f'列 {bi} 段 {k}: 行数 {n}')
            rh = (yb - yh) / n
            for r in inner:
                c = (r[0] + r[1]) / 2
                q = (c - yh) / rh
                if abs(q - round(q)) > 0.08:
                    raise SystemExit(f'列 {bi} 段 {k}: 細線 y={c} が行の区切りに合わない')
            cw = (xr - xl) / 7
            cells = []
            for r in range(n):
                for c in range(7):
                    x0 = int(xl + c * cw + 3); x1 = int(xl + (c + 1) * cw - 3)
                    y0 = int(yh + r * rh + 3); y1 = int(yh + (r + 1) * rh - 3)
                    cell = a[y0:y1, x0:x1]
                    ch = y1 - y0
                    top_ = cell[: int(ch * 0.33)]
                    low = cell[int(ch * 0.33):]
                    ink = int(((top_.sum(axis=2) < 600)).sum())
                    boxes = []
                    for name, ref in REF.items():
                        cnt = int(near(low, ref).sum())
                        if BOX_AMBIG <= cnt < BOX_MIN:
                            raise SystemExit(f'列 {bi} 段 {k} 行 {r} 列 {c}: {name} の色が {cnt} px で曖昧')
                        if cnt >= BOX_MIN:
                            boxes.append(name)
                    red = int(reddish(low).sum())
                    red_kind = 'text' if red >= RED_TEXT else 'mid' if red >= RED_NOISE else None
                    cells.append({'row': r, 'col': c, 'digits': ink >= INK_MIN, 'boxes': boxes, 'red': red_kind})
            # 枠の直下 (約 20 px) の赤い字 = 注記
            below = a[bot[1] + 1: bot[1] + int(22 * sc), xl:xr]
            note_red = int(reddish(below).sum())
            months.append({'band': k, 'col': bi, 'rows': n, 'cells': cells, 'note_red': note_red,
                           'frame': [int(xl), int(hl[ti][0]), int(xr), int(bot[1] + 1)],
                           'note_box': [int(xl), int(bot[1] + 1), int(xr), int(bot[1] + int(22 * sc))]})
    # 4 段 × 3 列 → 4 月から並べる
    months.sort(key=lambda m: (m['band'], m['col']))
    return months


def text_parts(page):
    text = page.extract_text() or ''
    # 右端の縦書き: 地区名 (大きい字) と町内会の一覧 (右の列から読む)
    cols = {}
    for c in page.chars:
        if c['x0'] > 770:
            cols.setdefault(round(c['x0'] / 4), []).append(c)
    title = ''
    towns = []
    for k in sorted(cols, reverse=True):
        v = sorted(cols[k], key=lambda c: c['top'])
        s = ''.join(c['text'] for c in v).strip()
        if round(v[0]['size']) >= 20:
            title += s
        else:
            towns.append(s)
    return {'text': text, 'title': title, 'towns': ''.join(towns)}


out = {}
for path in sys.argv[1:]:
    with pdfplumber.open(path) as pdf:
        if len(pdf.pages) != 1:
            raise SystemExit(f'{path}: {len(pdf.pages)} ページ')
        page = pdf.pages[0]
        a = flatten(page)
        out[path.rsplit('/', 1)[-1]] = {'months': read_calendar(a), **text_parts(page)}
json.dump(out, sys.stdout, ensure_ascii=False)
