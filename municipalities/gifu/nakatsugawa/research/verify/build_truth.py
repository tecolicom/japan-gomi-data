#!/usr/bin/env python3
"""4 系統 (日本語版 OCR / 英 / 中 / 葡 テキスト層) を行ごとに突き合わせ、
不一致を列挙し、日本語版を正とした truth.json を書く。
使い方: build_truth.py <checkdir> <srcdir(PDF)>
地区名・燃えるごみの曜日・行の構成は日本語版 PDF の目視転記 (下の COURSES)。
曜日の組は英語版の右欄 (Mon.&Thu. / Tue.&Fri. の y 位置) とも一致することを確認済み。
"""
import sys, json, os
D = sys.argv[1]
MO, TH, TU, FR = 0, 3, 1, 4
# (コース番号, 日本語版の地区欄, 燃えるごみ曜日, [行の種類...])
#  NB=燃えないごみ RES=資源・硬質・有害ごみ (中津) / 資源・硬質ごみ (恵北) HAZ=有害ごみ
#  NBRES=燃えないごみ、資源・硬質ごみ (付知) WH=リサイクル倉庫 (資源・硬質・有害ごみ。付知、月2回)
N = ['NB', 'RES']; K = ['NB', 'RES', 'HAZ']
COURSES = [
 (1, '10区・11区・12区・新町区・一色区', 'MO,TH', N),
 (2, '中央区・14区・16区', 'MO,TH', N),
 (3, '東7区・西7区・8区・9区・昭和区', 'MO,TH', N),
 (4, '17区・18区・東18区・24区・銭亀区・丸山警察官舎・丸山団地区・ビレッジハウス中津川第三・子野区・松田区', 'MO,TH', N),
 (5, '19区・川上21区・実戸区・中村区・ビレッジハウス中津川第二・尾鳩区', 'MO,TH', N),
 (6, '苗木地区', 'MO,TH', N),
 (7, '落合地区・神坂地域', 'MO,TH', N),
 (8, '1区・2区・3区・4区・5区・6区・手賀野上区・会所ヶ丘区・ビレッジハウス中津川', 'TU,FR', N),
 (9, '23区・桃山区・西ヶ丘区・大平区・山手区・後田区・大峡区・共栄区・松源寺区', 'TU,FR', N),
 (10, '千旦林地区', 'TU,FR', N),
 (11, '茄子川地区', 'TU,FR', N),
 (12, '阿木地区', 'TU,FR', N),
 (13, '山口地区・馬籠地域', 'MO,TH', K),
 (14, '坂下地区 (坂下・上野)', 'MO,TH', K),
 (15, '川上地区', 'MO,TH', K),
 (16, '加子母地区 (有害ごみは総合事務所東側車庫 9-13時)', 'MO,TH', K),
 (17, '付知町地区 (リサイクル倉庫 8時-正午)', 'TU,FR', ['NBRES', 'WH', 'WH']),
 (18, '福岡地区 (田瀬・下野・福岡・高山)', 'TU,FR', K),
 (19, '蛭川地区 (有害ごみはひとつばたご広場 当日8時まで)', 'TU,FR', K),
]
ja = json.load(open(f'{D}/ja_n.json'))['rows'][:24] + json.load(open(f'{D}/ja_k.json'))['rows'][:21]
ja_cells = [r['cells'] for r in ja]
# 外国語版は付知の「燃えないごみ」「資源・硬質ごみ」が別の行 (同じ日付) なので 1 行多い。
def foreign(name):
    rows = [r['cells'] for r in json.load(open(f'{D}/{name}.json'))['rows']]
    assert len(rows) == 46, (name, len(rows))
    i = 24 + 12  # 付知の 1 行目 (恵北の 13 行目)
    keep = rows[:i] + rows[i+1:]
    return keep, (rows[i] == rows[i+1])
srcs = {'ja_ocr': ja_cells}
notes = []
for nm in ['804eigoban', '805chugokugoban', '806porutogarugoban']:
    rows, same = foreign(nm); srcs[nm] = rows
    if not same: notes.append(f'{nm}: 付知の燃えない/資源が別日付')
MON = ['4月','5月','6月','7月','8月','9月','10月','11月','12月','1月','2月','3月']
diffs = []
labels = []
for c, name, bd, kinds in COURSES:
    for k in kinds: labels.append((c, name, k))
assert len(labels) == 45 == len(ja_cells), (len(labels), len(ja_cells))
for i, (c, name, k) in enumerate(labels):
    for m in range(12):
        vals = {s: srcs[s][i][m] for s in srcs}
        if len(set(map(str, vals.values()))) > 1:
            diffs.append({'course': c, 'name': name, 'kind': k, 'month': MON[m], **vals})
# 燃えるごみ曜日の機械検査: 日本語版 PDF の燃えるごみ欄を上下に分ける横罫 (x0<730, x1>750) の y と
# 各コース先頭行の y を比べ、罫より上 = 月・木 / 下 = 火・金 であることを確かめる。
import pdfplumber
SRC = sys.argv[2]
def split_y(pdf):
    p = pdfplumber.open(pdf).pages[0]
    ys = sorted({round(o['top'], 1) for o in p.lines + p.rects
                 if o['x0'] < 730 and o['x1'] > 750 and (o['bottom'] - o['top']) < 2 and 65 < o['top'] < 345})
    assert len(ys) == 1, ys
    return ys[0]
sy = {'n': split_y(f'{SRC}/R8nakatsutiku.pdf'), 'k': split_y(f'{SRC}/R8keihokutiku.pdf')}
i = 0
for c, name, bd, kinds in COURSES:
    top = ja[i]['top_pt']; part = 'n' if c <= 12 else 'k'
    want = 'MO,TH' if top < sy[part] else 'TU,FR'
    if want != bd: diffs.append({'course': c, 'name': name, 'burnable_table': bd, 'burnable_by_rule_line': want})
    i += len(kinds)
print('燃えるごみ欄の境界罫 y =', sy)
# truth: 日本語版を正とする
truth = []
i = 0
for c, name, bd, kinds in COURSES:
    rows = []
    for k in kinds:
        rows.append({'kind': k, 'days': ja_cells[i]}); i += 1
    truth.append({'course': c, 'name_ja': name, 'burnable': bd, 'rows': rows})
json.dump({'courses': truth}, open(f'{D}/truth.json', 'w'), ensure_ascii=False, indent=1)
print('行数 45 / マス', 45 * 12, '/ 4 系統の不一致', len(diffs))
for d in diffs: print(json.dumps(d, ensure_ascii=False))
for n in notes: print('NOTE', n)
