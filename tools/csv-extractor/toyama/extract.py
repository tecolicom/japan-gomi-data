#!/usr/bin/env python3
"""富山市の一次ソース (Excel) と町名索引 (HTML) を JSON に抽出する (stdout へ出す)。

入力 (cache/ のファイル):
  8eNN.xlsx (NN=01..60)  一次ソース。地区別カレンダー令和8年度版。
      シート 1 枚 (地区番号名)。ヘッダ (1〜5 行目) に地区名・地区番号と
      品目ごとの収集規則 (頻度・第n・曜日) がセル値で入り、6 行目以降に
      4 四半期ブロック × 3 か月の月別グリッド (日付行と品目行が交互) が並ぶ。
      品目セルは略称 (可燃/不燃/プラ/びん/紙/ペット/缶) の複合文字列。
      6 週必要な月 (2026年5月・8月、2027年1月) は 6 組目の日付行・品目行が
      資源集団回収の行・注記行と重なる (2026-12-06 に PDF 目視で発見し対応)。
  town-index-NN.html (40 本)  町名索引「町名からさがす」。h3 が町名 (読み付き)、
      直後のリンクが地区ページ。町名 → 地区番号の対応はこちらが正典。
  district-NN.urls.json  fetch.mjs が解決した地区ページ URL (索引リンクの突合用)。

グリッドの日付セルは列位置 (日〜土) と実曜日が一致することを全セルで検査する
(ずれていればレイアウトが想定と違うので throw する)。
品目セルの未知の文字列は黙って捨てず unknown として返し、parse.mjs 側で throw させる。

出力: {"districts": [...], "towns": [...]}
使い方: python3 extract.py <cache_dir>
"""
import json
import os
import re
import sys
import unicodedata
import urllib.parse

import openpyxl

TOKENS = ['可燃', '不燃', 'プラ', 'ペット', 'びん', '紙', '缶']


def norm(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', str(s)))


def tokenize(cell):
    """品目セル → (略称トークンのリスト, 未知の残り文字列)。"""
    s = norm(cell)
    out, unknown, i = [], '', 0
    while i < len(s):
        for tok in TOKENS:
            if s.startswith(tok, i):
                out.append(tok)
                i += len(tok)
                break
        else:
            unknown += s[i]
            i += 1
    # 括弧だけの残り (例: 不燃(缶) の括弧) は未知扱いにしない
    if unknown.strip('()') == '':
        unknown = ''
    return out, unknown


# グリッドのブロック配置 (0-indexed 行): 見出し行 / 曜日行 / (日付行, 品目行) x5 /
# 資源集団回収行 / 注記行。月列は 7 列 + 1 列空き x3。
BLOCKS = [(5, 2026, [4, 5, 6]), (20, 2026, [7, 8, 9]),
          (35, 2026, [10, 11, 12]), (50, 2027, [1, 2, 3])]


def extract_xlsx(path, num, cache):
    wb = openpyxl.load_workbook(path, data_only=True)
    if wb.sheetnames != [str(num)]:
        raise RuntimeError(f'地区 {num}: 想定外のシート構成 {wb.sheetnames}')
    ws = wb[str(num)]

    name = ws.cell(row=1, column=15).value  # O1: 地区名 (長い正式名)
    num_cell = ws.cell(row=1, column=23).value  # W1: 地区番号
    if str(num_cell).strip() != str(num):
        raise RuntimeError(f'地区 {num}: W1 の地区番号が一致しない: {num_cell!r}')
    # 地区ページの <title> から短い地区名 ((37) 杉原・保内 の後半) を取る
    with open(os.path.join(cache, f'district-{num:02d}.html'), encoding='utf-8') as fh:
        html = fh.read()
    tm = re.search(r'<title>（\d+）(.*?)｜', html)
    title_name = (re.sub(r'のごみ・資源物収集カレンダー$', '', tm.group(1)).strip()
                  if tm else str(name).strip())

    # ヘッダ規則ブロック: 左 (B,E,G,I) / 右 (L,O,Q,S)、行 2〜5
    header = []
    for (nc, fc, tc, dc) in [(2, 5, 7, 9), (12, 15, 17, 19)]:
        for r in range(2, 6):
            n = ws.cell(row=r, column=nc).value
            if not n or not str(n).strip():
                continue
            header.append({
                'name': str(n),
                'freq': str(ws.cell(row=r, column=fc).value or ''),
                'nth': str(ws.cell(row=r, column=tc).value or ''),
                'dow': str(ws.cell(row=r, column=dc).value or ''),
            })

    import datetime
    grid = {}
    unknown_cells = []
    for brow, year, months in BLOCKS:
        for mi, month in enumerate(months):
            col0 = mi * 8
            # (日付行, 品目行) は 5 組が基本だが、6 週必要な月 (2026年5月・8月、
            # 2027年1月) は 6 組目が資源集団回収の行 (+12) と注記行 (+13) に重なる。
            # 6 組目の日付行には資源集団回収のラベル (文字列) も混ざるが、
            # 日付は数値セルだけを読むので混同しない。
            for k in range(6):
                drow = brow + 2 + 2 * k  # 0-indexed
                for wd in range(7):
                    c = col0 + wd
                    dv = ws.cell(row=drow + 1, column=c + 1).value
                    if not isinstance(dv, (int, float)) or not dv:
                        continue
                    day = int(dv)
                    real_wd = (datetime.date(year, month, day).weekday() + 1) % 7
                    if real_wd != wd:
                        raise RuntimeError(
                            f'地区 {num}: {year}-{month}-{day} の列位置 (曜日 {wd}) が実曜日と不一致')
                    iv = ws.cell(row=drow + 2, column=c + 1).value
                    if not isinstance(iv, str) or not iv.strip():
                        continue
                    if '資源集団回収' in iv or '予定日をご記入ください' in iv:
                        continue  # 6 組目と重なる記入欄のラベル・注記
                    toks, unknown = tokenize(iv)
                    iso = f'{year}-{month:02d}-{day:02d}'
                    if unknown:
                        unknown_cells.append({'date': iso, 'cell': iv, 'unknown': unknown})
                    if toks:
                        grid[iso] = toks
            # 資源集団回収の行 (記入欄) は日程ではない。ラベルだけ確認して読み飛ばす
            grow = brow + 12
            labels = [str(ws.cell(row=grow + 1, column=mi * 8 + cc + 1).value or '')
                      for cc in range(7)]
            if not any('資源集団回収' in x for x in labels):
                raise RuntimeError(f'地区 {num}: {year}年{month}月ブロックに資源集団回収の行が無い')
    return {'num': num, 'name': str(name).strip(), 'title_name': title_name,
            'header': header, 'grid': grid, 'unknown_cells': unknown_cells}


def extract_towns(cache):
    # 地区ページ URL のパス → 地区番号
    path_to_num = {}
    for nn in range(1, 61):
        with open(os.path.join(cache, f'district-{nn:02d}.urls.json'), encoding='utf-8') as fh:
            info = json.load(fh)
        path_to_num[urllib.parse.urlparse(info['page']).path] = info['num']
    towns = []
    for i in range(1, 41):
        with open(os.path.join(cache, f'town-index-{i:02d}.html'), encoding='utf-8') as fh:
            html = fh.read()
        for part in re.split(r'<h3>', html)[1:]:
            m = re.match(r'(.*?)</h3>', part, re.S)
            if not m:
                continue
            h3 = re.sub(r'<[^>]+>', '', m.group(1)).strip()
            seg = part[:3000]
            districts = []
            seen = set()
            for am in re.finditer(r'href="([^"]+)"', seg):
                # 索引ページ (1010233 配下) からの相対リンクを絶対パスへ直す
                path = urllib.parse.urlparse(
                    urllib.parse.urljoin('https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/x.html', am.group(1))).path
                if path not in path_to_num or path_to_num[path] in seen:
                    continue
                num = path_to_num[path]
                seen.add(num)
                # リンクの直後には「カレンダー番号（NN）」と続き、地区を限定する
                # 注記 (（5・6区、泉町）等) が括弧で付くことがある
                close = seg.find('</a>', am.end())
                after = seg[close + 4:] if close >= 0 else ''
                nxt = after.find('<a ')
                tail = re.sub(r'<[^>]+>', '', after[:nxt if nxt >= 0 else 200])
                qm = re.match(r'\s*カレンダー番号\s*[（(]\s*\d*\s*[）)]\s*[（(]([^）)]*)[）)]', tail)
                entry = {'num': num}
                if qm and qm.group(1).strip():
                    entry['qualifier'] = qm.group(1).strip()
                districts.append(entry)
            towns.append({'h3': h3, 'districts': districts})
    return towns


def main():
    cache = sys.argv[1]
    districts = []
    for nn in range(1, 61):
        districts.append(extract_xlsx(os.path.join(cache, f'8e{nn:02d}.xlsx'), nn, cache))
    out = {'districts': districts, 'towns': extract_towns(cache)}
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
