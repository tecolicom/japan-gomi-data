# 小矢部市: 円で読んだ可燃の日 + 土曜の日付表 (文字層を目で確認した書き写し) と PR の展開を比べる
import json, sys
D = sys.argv[1]; pr = json.load(open(f'{D}/pr.json'))
B = {'getumoku': set(json.load(open(f'{D}/circ_getumoku.json'))), 'kakin': set(json.load(open(f'{D}/circ_kakin.json')))}
SAT = {1: '4/4 5/2 6/6 7/4 8/1 9/5 10/3 11/7 12/5 1/9 2/6 3/6', 2: '4/11 5/9 6/13 7/11 8/8 9/12 10/10 11/14 12/12 1/16 2/13 3/13',
       3: '4/18 5/16 6/20 7/18 8/22 9/19 10/17 11/21 12/19 1/23 2/20 3/20', 4: '4/25 5/23 6/27 7/25 8/29 9/26 10/24 11/28 12/26 1/30 2/27 3/27'}
def iso(md): m, d = map(int, md.split('/')); return f'{2027 if m < 4 else 2026}-{m:02d}-{d:02d}'
SAT = {k: {iso(x) for x in v.split()} for k, v in SAT.items()}
# 土曜の表の列 (x 位置): 第1 石動5、第2 埴生・松沢・若林・薮波、第3 正得・荒川・子撫・宮島・水島、第4 南谷・北蟹谷・津沢・東蟹谷
GRP = {**{a: 1 for a in ['石動西部', '石動中部', '石動東部', '石動北部', '石動南部']}, **{a: 2 for a in ['埴生', '松沢', '若林', '薮波']},
       **{a: 3 for a in ['正得', '荒川', '子撫', '宮島', '水島']}, **{a: 4 for a in ['南谷', '北蟹谷', '津沢', '東蟹谷']}}
MOKU = ['石動西部', '石動中部', '石動東部', '石動北部', '石動南部', '南谷', '子撫', '宮島', '水島', '薮波']  # getumoku.pdf の題
tot = ok = 0; bad = []; seen = set()
for k, v in pr.items():
    for a in v['areas']:
        a = a if isinstance(a, str) else a['name']; seen.add(a)
        b = B['getumoku' if a in MOKU else 'kakin']; s = SAT[GRP[a]]
        for d in sorted(set(v['cal']) | b | s):
            g = set(v['cal'].get(d, [])); m = set()
            if d in b: m.add('burnable')
            if d in s: m |= {'non_burnable', 'metal', 'glass_bottle', 'beverage_can', 'pet_bottle', 'paper', 'plastic', 'hazardous'}
            tot += 1
            if g == m: ok += 1
            else: bad.append((a, d, sorted(m - g), sorted(g - m)))
print('地区', len(seen), '欠け', set(GRP) - seen, '日', tot, '一致', ok); print(bad[:10])
