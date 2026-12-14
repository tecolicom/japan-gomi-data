# 射水市 PR #35 の照合。表の日付は parse_table.py の出力 (t_<pdf>.json)、放生津②だけ hojyozu2.json (目で書き写し)。
# 行のまとまり・アイコン・燃えるごみの曜日は画像を目で見て決めた (下の SPEC)。parse_table のアイコン画素数とも突き合わせる。
# 使い方: python3 -I compare_imizu.py <t_json のディレクトリ> <pr.json>
import sys, json, datetime as dt, collections
tdir, prf = sys.argv[1], sys.argv[2]
here = __file__.rsplit('/', 1)[0]
MO = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]
CAT = {'N': 'non_burnable', 'P': 'plastic', 'C': 'beverage_can', 'B': 'glass_bottle', 'T': 'pet_bottle', 'K': 'paper'}
JP = {'燃': 'N', 'プラ': 'P', '缶': 'C', 'びん': 'B', 'ペット': 'T', '紙': 'K'}
# 各 PDF の行のアイコン (目で読んだもの)
ICONS = {
 'daimon_north': 'P P P P B N N C K T',
 'daimon_south': 'K T N N P P P P B C',
 'shinminato': 'NPCK NPBT NPCK NPBT NPCK NPBT NPCK NPBT NPCK NPBT NPCK NPBT',
 'oshima1': 'N N P P P P N N P P P P CBTK',
 'oshima2': 'N N P P P P N N P P P P CBTK',
 'hibari': 'N N N N N N N N PCB P PTK P',
 'hojyozu': 'NPCK P NPBT P P NPCK P NPBT NPCK P NPBT P',
 'kurokawa_ikeda_ogo': 'N N N N P PKT P PCB P PCB P PKT',
 'nakahushiki_ebie_hongo_tsukahara': 'NPCK P NPBT P NPCK P NPBT P P NPCK P NPBT',
 'sanga_hashigejyo_kanayama': 'N N N N N N P PCB P PTK PTK P PCB P',
 'shimo': 'P NP PTKCB NP',
 'taikoyama_nakataikoyama_minamitaikoyama': 'N N N N PTK P PCB P P PTK P PCB',
 'tsukurimichi_kataguchi_horioka_shichimi': 'NPCK P NPBT P P NPCK P NPBT NPCK P NPBT P P NPCK P NPBT',
}
MT, TF = (0, 3), (1, 4)
# PR のコース → (PDF, 燃えるごみの曜日 or None, 表の行)
R = lambda a, b: list(range(a, b))
SPEC = {
 'daimon-north': ('daimon_north', MT, R(0, 10)),
 'daimon-south': ('daimon_south', TF, R(0, 10)),
 'shinminato-1-moth': ('shinminato', MT, [0, 1]),   # 緑 (表は「緑」、囲みは「緑町」)
 'shinminato-1-tufr': ('shinminato', TF, [0, 1]),   # 中央町・桜町
 'shinminato-2-moth': ('shinminato', MT, [2, 3]),   # 善光寺自治会
 'shinminato-2-tufr': ('shinminato', TF, [2, 3]),
 'shinminato-3-tufr': ('shinminato', TF, [4, 5]),   # 本町一丁目
 'shinminato-3-x': ('shinminato', None, [4, 5]),    # 南長徳寺自治会1区 (表だけ)
 'shinminato-4-x': ('shinminato', None, [6, 7]),    # 奈呉町自治会 (表だけ)
 'shinminato-5-tufr': ('shinminato', TF, [8, 9]),   # 港町
 'shinminato-6-moth': ('shinminato', MT, [10, 11]), # 西新湊(南長徳寺自治会の一部)
 'shinminato-6-tufr': ('shinminato', TF, [10, 11]), # 庄川本町
 'oshima1-a': ('oshima1', MT, [0, 1, 2, 3, 4, 5, 12]),
 'oshima1-b': ('oshima1', TF, R(6, 13)),
 'oshima1-c': ('oshima1', MT, R(6, 13)),            # 小島2〜4区: 表は B、囲みは月木
 'oshima2-a-moth': ('oshima2', MT, [0, 1, 2, 3, 4, 5, 12]),
 'oshima2-a-tufr': ('oshima2', TF, [0, 1, 2, 3, 4, 5, 12]),
 'oshima2-b-moth': ('oshima2', MT, R(6, 13)),
 'oshima2-b-tufr': ('oshima2', TF, R(6, 13)),
 'hibari': ('hibari', MT, [0, 1, 8, 9, 10, 11]),
 'hibari-sakuramachi': ('hibari', TF, [2, 3, 8, 9, 10, 11]),
 'hibari-motomachi': ('hibari', TF, [4, 5, 8, 9, 10, 11]),
 'hibari-wakabamachi': ('hibari', MT, [6, 7, 8, 9, 10, 11]),
 'hojyozu-1-moth': ('hojyozu', MT, [0, 1, 2, 3]),
 'hojyozu-1-tufr': ('hojyozu', TF, [0, 1, 2, 3]),
 'hojyozu-2-x': ('hojyozu', None, [4, 5, 6, 7]),
 'hojyozu-3-x': ('hojyozu', None, [8, 9, 10, 11]),
 'hojyozu-burn-moth': ('hojyozu', MT, []),          # 二の丸町 (囲みだけ)
 'hojyozu-burn-tufr': ('hojyozu', TF, []),          # 荒屋本町自治会・放生津町 (囲みだけ)
 'hojyozu2-burn-moth': ('hojyozu2', MT, []),        # 獅子絵田自治会 (囲みだけ)
 'hojyozu2-tatemachi': ('hojyozu2', MT, [0, 1, 2, 3]),
 'hojyozu2-chuomachi': ('hojyozu2', TF, [4, 5, 6, 7]),
 'hojyozu2-nakashinminato': ('hojyozu2', MT, [8, 9, 10, 11]),
 'kurokawa-ikeda': ('kurokawa_ikeda_ogo', MT, [0, 1, 4, 5, 6, 7]),
 'ogo': ('kurokawa_ikeda_ogo', TF, [2, 3, 8, 9, 10, 11]),
 'ebie': ('nakahushiki_ebie_hongo_tsukahara', TF, [0, 1, 2, 3]),
 'shoseimachi-hongo': ('nakahushiki_ebie_hongo_tsukahara', TF, [4, 5, 6, 7]),
 'tsukahara': ('nakahushiki_ebie_hongo_tsukahara', TF, [8, 9, 10, 11]),
 'sanga': ('sanga_hashigejyo_kanayama', TF, [0, 1, 6, 7, 8, 9]),
 'hashigejyo-kanayama': ('sanga_hashigejyo_kanayama', MT, [2, 3, 6, 7, 8, 9]),
 'yumemino': ('sanga_hashigejyo_kanayama', TF, [4, 5, 10, 11, 12, 13]),
 'shimo': ('shimo', TF, [0, 1, 2, 3]),
 'taikoyama': ('taikoyama_nakataikoyama_minamitaikoyama', TF, [0, 1, 4, 5, 6, 7]),
 'nakataikoyama-7': ('taikoyama_nakataikoyama_minamitaikoyama', MT, [2, 3, 4, 5, 6, 7]),
 'minamitaikoyama': ('taikoyama_nakataikoyama_minamitaikoyama', MT, [2, 3, 8, 9, 10, 11]),
 'tsukurimichi': ('tsukurimichi_kataguchi_horioka_shichimi', MT, [0, 1, 2, 3]),
 'kataguchi': ('tsukurimichi_kataguchi_horioka_shichimi', MT, [4, 5, 6, 7]),
 'horioka': ('tsukurimichi_kataguchi_horioka_shichimi', MT, [8, 9, 10, 11]),
 'shichimi': ('tsukurimichi_kataguchi_horioka_shichimi', MT, [12, 13, 14, 15]),
}
def load(pdf):
    if pdf == 'hojyozu2':
        rows = []
        for r in json.load(open(f'{here}/hojyozu2.json'))['rows']:
            ds = []
            for m, v in zip(MO, r['d']):
                y = 2026 if m >= 4 else 2027
                if isinstance(v, str):
                    a, b = map(int, v.split('/')); ds.append(dt.date(2026 if a >= 4 else 2027, a, b))
                else: ds.append(dt.date(y, m, v))
            rows.append((ds, r['icons']))
        return rows
    t = json.load(open(f'{tdir}/t_{pdf}.json'))
    ic = ICONS[pdf].split()
    assert len(ic) == len(t['rows']), pdf
    rows = []
    for r, i in zip(t['rows'], ic):
        assert len(r['dates']) == 12, (pdf, r['label'])
        seen = {JP[k] for k, v in r['icon_px'].items() if v > 300}
        # 画素数は色の違う版や結合セルで取りこぼす。目視に無い絵が画素で出たら食い違いとして出す
        if seen - set(i): print('  目視に無い絵が画素で出た', pdf, ''.join(r['label']), sorted(seen), i)
        rows.append(([dt.date.fromisoformat(d) for d in r['dates'].values()], i))
    return rows
D0 = dt.date(2026, 4, 1); days = [D0 + dt.timedelta(i) for i in range(365)]
def burn(wds):
    return {d for d in days if d.weekday() in wds and not (dt.date(2026, 12, 30) <= d <= dt.date(2027, 1, 3))}
pr = json.load(open(prf))
tot = ok = 0; bad = []
for k, (pdf, wds, idx) in SPEC.items():
    rows = load(pdf)
    exp = collections.defaultdict(set)
    if wds: [exp[d].add('burnable') for d in burn(wds)]
    for i in idx:
        ds, ic = rows[i]
        for d in ds:
            for c in ic: exp[d].add(CAT[c])
    got = {dt.date.fromisoformat(d): set(v) for d, v in pr[k]['cal'].items()}
    for d in days:
        tot += 1
        if exp.get(d, set()) == got.get(d, set()): ok += 1
        else: bad.append((k, str(d), sorted(exp.get(d, set())), sorted(got.get(d, set()))))
missing = set(pr) - set(SPEC)
print('コース', len(SPEC), 'PR', len(pr), '対応なし', missing)
print('日', tot, '一致', ok, '不一致', len(bad))
for b in bad[:60]: print(' ', *b)
