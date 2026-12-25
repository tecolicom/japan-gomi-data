# 東川町「ごみ収集日のご案内」(03-gomisyusyubi(2).pdf) のテキスト層 → 表のマスごとの文字列 (JSON)。
#
# PDF は Excel 2013 の出力で、1 ページに 3 つの表 (燃やせるごみ / 燃やせないゴミ / 資源ごみ) がある。
# マスの境目は罫線 (幅 1pt ほどの rect) から取る。見出しの文字と位置が想定と違えば止まる。
# 使い方: python extract.py <pdf>   → stdout に JSON
import json
import sys

import pdfplumber

pdf = pdfplumber.open(sys.argv[1])
if len(pdf.pages) != 1:
    sys.exit(f'ページ数が {len(pdf.pages)} (1 ページを想定)')
page = pdf.pages[0]
words = page.extract_words(keep_blank_chars=True, x_tolerance=1.5)


def fail(msg):
    sys.exit('extract.py: ' + msg)


def find(text):
    hits = [w for w in words if w['text'] == text]
    if len(hits) != 1:
        fail(f'「{text}」が {len(hits)} 個')
    return hits[0]


# 罫線: 縦線 (幅 < 2) と横線 (高さ < 3)
vrects = [r for r in page.rects if r['width'] < 2 and r['height'] > 50]
hlines = sorted({round(r['top']) for r in page.rects if r['height'] < 3 and r['width'] > 500})

t_burn = find('燃やせるごみ')['top']
t_nb = find('燃やせないゴミ')['top']
t_res = find('資源ごみ（リサイクル資源）')['top']
if not (t_burn < t_nb < t_res):
    fail('表の並びが想定と違う')


def cols_between(top, bottom, headers):
    """見出しの語の x から、その列の左右の罫線を決める"""
    out = {}
    for key, text in headers.items():
        hs = [w for w in words if w['text'] == text and top < w['top'] < bottom]
        if len(hs) != 1:
            fail(f'{text} が {len(hs)} 個 ({top}〜{bottom})')
        x = hs[0]['x0']
        vlines = sorted({round(r['x0']) for r in vrects if r['top'] < bottom and r['bottom'] > top})
        left = max(v for v in vlines if v <= x)
        right = min(v for v in vlines if v > x)
        out[key] = (left, right)
    return out


def cell_words(x0, x1, y0, y1):
    ws = [w for w in words if x0 <= w['x0'] < x1 and y0 < w['top'] < y1]
    return [w['text'].strip() for w in sorted(ws, key=lambda w: (round(w['top']), w['x0'])) if w['text'].strip()]


DAYS = {'MO': '月曜日', 'TU': '火曜日', 'WE': '水曜日', 'TH': '木曜日', 'FR': '金曜日'}
result = {}

# ── 燃やせるごみ: 列 = 曜日。行は上 (戸別収集) と下 (ステーション併用) の 2 段 ──
nb_top = max(h for h in hlines if h < t_nb)
burn_cols = cols_between(t_burn, nb_top, DAYS)
burn_hl = [h for h in hlines if t_burn < h < nb_top]
# 見出し行の下の線 (119) / 2 段の境目 (251) / 表の下 (449)
if len(burn_hl) != 4:
    fail(f'燃やせるごみの横線が {burn_hl}')
_, head_bottom, mid, bottom = burn_hl
result['burnable'] = {}
for d, (x0, x1) in burn_cols.items():
    result['burnable'][d] = {
        'kobetsu': cell_words(x0, x1, head_bottom, mid),
        'station': cell_words(x0, x1, mid, bottom),
    }

# ── 燃やせないゴミ: 列 = 曜日 (火〜金)、行 = 月の n 回目 ──
res_top = max(h for h in hlines if h < t_res)
nb_cols = cols_between(t_nb, res_top, {k: v for k, v in DAYS.items() if k != 'MO'})
nb_hl = [h for h in hlines if t_nb < h < res_top]
# 見出しの帯の下 (490)・曜日の行の下 (512)・各回の境目・「収集場所」の行
rows = {}
for n in range(1, 5):
    lab = find(f'月の{"１２３４"[n - 1]}回目')
    y0 = max(h for h in nb_hl if h < lab['top'])
    y1 = min(h for h in nb_hl if h > lab['top'])
    rows[n] = (y0, y1)
result['non_burnable'] = {}
for n, (y0, y1) in rows.items():
    for d, (x0, x1) in nb_cols.items():
        result['non_burnable'][f'{n}-{d}'] = cell_words(x0, x1, y0, y1)

# ── 資源ごみ: 列 = 「月の１回目・３回目」「月の２回目・４回目」、曜日は土曜日 ──
if not any(w['text'] == '土曜日' and w['top'] > t_res for w in words):
    fail('資源ごみの曜日「土曜日」が無い')
res_cols = cols_between(t_res, page.height, {'1,3': '月の１回目・３回目', '2,4': '月の２回目・４回目'})
h_res = [h for h in hlines if h > t_res]
y0 = min(h for h in hlines if h > find('月の１回目・３回目')['top'])
y1 = max(h_res)
result['resource'] = {k: cell_words(x0, x1, y0, y1) for k, (x0, x1) in res_cols.items()}

# 拾い残しの検査用に、ページの語をすべて付ける (build.mjs が見出し以外の語の行き先を確かめる)
result['all_words'] = [w['text'].strip() for w in words if w['text'].strip()]
json.dump(result, sys.stdout, ensure_ascii=False, indent=1)
