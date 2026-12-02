#!/usr/bin/env python3
"""大田区の一次ソースと不燃日付一覧を JSON に抽出する (stdout へ出す)。

入力 (cache/ のファイル):
  shigen.xlsx  一次ソース (都 OD カタログ XLSX)。シート「R07全域」88 行 × 8 列。
               セル結合が多い (空欄 = 結合元の値) ので結合範囲で埋めてから返す。
  funen.xls    照合ソース (不燃ごみ 令和8年度実日付一覧、旧 .xls)。
               日付は Excel シリアル値。年だけ誤った値が混ざるので生のまま返す
               (裁定は verify.mjs 側で行う。ここで直さない)。

区公式 PDF (shuushuuyoubi.pdf / 事務所別カレンダー) は fetch で控えを取るが、
機械抽出には使わない。縦方向に結合した日程セルを pdfplumber の表抽出が
隣の行へ割り当ててしまう行が複数あり (蒲田本町・田園調布南などで実測)、
行単位の突合に耐えないため。令和8年度の日付レベルの照合は、年末年始ページの
住所別一覧 (HTML 表) と本ファイルの不燃一覧で行う。

出力: {"xlsx_rows": [...], "funen_groups": [...]}
使い方: python3 extract.py <cache_dir>
"""
import json
import os
import sys

import openpyxl
import xlrd


def cell_str(v):
    if v is None:
        return None
    s = str(v).strip()
    return s if s else None


def extract_xlsx(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    if wb.sheetnames != ['R07全域']:
        raise RuntimeError(f'想定外のシート構成: {wb.sheetnames}')
    ws = wb['R07全域']
    grid = [[c.value for c in row] for row in ws.iter_rows(min_row=1, max_row=ws.max_row, max_col=8)]
    # セル結合を埋める (結合元の値を範囲全体へ)
    for rng in ws.merged_cells.ranges:
        v = grid[rng.min_row - 1][rng.min_col - 1]
        for r in range(rng.min_row - 1, rng.max_row):
            for c in range(rng.min_col - 1, rng.max_col):
                if grid[r][c] is None:
                    grid[r][c] = v
    rows = []
    for g in grid[1:]:  # 1 行目は見出し
        rows.append({
            'kana': cell_str(g[0]),
            'town': cell_str(g[1]),
            'chome': cell_str(g[2]),
            'plastic': cell_str(g[3]),
            'resource': cell_str(g[4]),
            'burnable': cell_str(g[5]),
            'non_burnable': cell_str(g[6]),
            'office': cell_str(g[7]),
        })
    return rows


def extract_funen_xls(path):
    """不燃ごみ実日付一覧 (旧 .xls)。6 ブロック × 左右 2 グループ。
    各グループ 12 行 (4月〜翌3月) × 2 日。シリアル値は ISO 日付文字列へ変換して
    生のまま返す (年の誤記を含む)。'ー'/'-' はそのまま文字列で返す。"""
    book = xlrd.open_workbook(path)
    sh = book.sheet_by_index(0)
    groups = []
    for sr in (2, 14, 26, 38, 50, 62):
        for label_col, date_cols in ((0, (1, 2)), (3, (4, 5))):
            label = str(sh.cell_value(sr, label_col)).replace('\n', '')
            months = []
            for mi in range(12):
                vals = []
                for c in date_cols:
                    v = sh.cell_value(sr + mi, c)
                    if isinstance(v, float):
                        vals.append(xlrd.xldate_as_datetime(v, book.datemode).date().isoformat())
                    else:
                        vals.append(str(v))
                months.append(vals)
            groups.append({'label': label, 'months': months})
    return groups


def main():
    cache = sys.argv[1]
    out = {
        'xlsx_rows': extract_xlsx(os.path.join(cache, 'shigen.xlsx')),
        'funen_groups': extract_funen_xls(os.path.join(cache, 'funen.xls')),
    }
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
