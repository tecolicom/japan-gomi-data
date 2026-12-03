#!/usr/bin/env python3
"""大田区の一次ソースと不燃日付一覧を JSON に抽出する (stdout へ出す)。

入力 (cache/ のファイル):
  shigen.xlsx  一次ソース (都 OD カタログ XLSX)。シート「R07全域」88 行 × 8 列。
               セル結合が多い (空欄 = 結合元の値) ので結合範囲で埋めてから返す。
  funen.xls    照合ソース (不燃ごみ 令和8年度実日付一覧、旧 .xls)。
               日付は Excel シリアル値。年だけ誤った値が混ざるので生のまま返す
               (裁定は verify.mjs 側で行う。ここで直さない)。

区公式 PDF のうち shuushuuyoubi.pdf は fetch で控えを取るだけで機械抽出には
使わない。事務所別「プラ・資源・ごみ収集曜日一覧」(令和8年度) は、表抽出
(セル推定) では縦方向に結合した日程セルを隣の行へ割り当ててしまう行が複数
あるため、単語の座標 (列帯) だけで行を復元して verify.mjs の照合 C に使う。
結合セルは同じ値のトークンが 1 つしか現れないので、照合 C は「連続重複を
畳んだトークン列」の一致で判定する (verify.mjs 側)。

出力: {"xlsx_rows": [...], "funen_groups": [...], "office_lines": {...}}
使い方: python3 extract.py <cache_dir>
"""
import json
import os
import sys

import openpyxl
import pdfplumber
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


def extract_office_lines(path, towns):
    """事務所別一覧 PDF (1 ページ) を単語座標で読み、行 (テキスト行) の列トークンを返す。
    列帯は見出しの座標で決める: 町名・丁目 x<300 (うち町名は既知の町名集合で判定する。
    丁目テキストの開始 x は事務所で揺れる) / プラ 308〜346 / 資源 346〜384 /
    可燃 384〜421 / 不燃 421〜485。それより右 (不燃の月別日付や右端の注記) は
    捨てる。セル推定はしない (結合セルの割り当て誤りを避ける)。"""
    with pdfplumber.open(path) as pdf:
        words = pdf.pages[0].extract_words()
    lines = {}
    for w in words:
        key = None
        for k in lines:
            if abs(k - w['top']) < 4:
                key = k
                break
        if key is None:
            key = w['top']
            lines[key] = []
        lines[key].append(w)
    out = []
    for top in sorted(lines):
        if top <= 70:  # 表の見出しより上 (タイトル行) は捨てる
            continue
        town = None
        chome = []
        cols = {}
        for w in sorted(lines[top], key=lambda x: x['x0']):
            x, t = w['x0'], w['text']
            if x < 300 and t in towns:
                town = t
            elif x < 300:
                chome.append(t)
            elif 308 <= x < 346:
                cols.setdefault('pla', t)
            elif 346 <= x < 384:
                cols.setdefault('res', t)
            elif 384 <= x < 421:
                cols.setdefault('bur', t)
            elif 421 <= x < 485:
                cols.setdefault('fun', t)
        if chome or cols:
            out.append({'town': town, 'chome': ''.join(chome), 'cols': cols})
    return out


def main():
    cache = sys.argv[1]
    xlsx_rows = extract_xlsx(os.path.join(cache, 'shigen.xlsx'))
    towns = {r['town'] for r in xlsx_rows}
    out = {
        'xlsx_rows': xlsx_rows,
        'funen_groups': extract_funen_xls(os.path.join(cache, 'funen.xls')),
        'office_lines': {
            office: extract_office_lines(os.path.join(cache, fname), towns)
            for office, fname in (('大森', 'office-omori.pdf'),
                                  ('調布', 'office-chofu.pdf'),
                                  ('蒲田', 'office-kamata.pdf'))
        },
    }
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
