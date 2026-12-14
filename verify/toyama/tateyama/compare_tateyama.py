# 立山町 PR の展開を、暦のマス (parse_cal.py の出力) と凡例・毎月収集集落リストから作った期待値と照合する。
# 使い方: python3 -I compare_tateyama.py cal.json pr.json
import sys, json
cal = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
M = 'M'  # 不燃は毎月第4水 (毎月収集地区)
# コース: (可燃 A/B, プラの地区名, リサイクルの地区名, 不燃の地区名 or M)。凡例の枠と集落リストから私が読んだ組
C = {'01': ('A','五百石A','五百石','五百石'), '02': ('B','五百石B','五百石','五百石'),
     '03': ('B','五百石B','五百石',M), '04': (None,None,'五百石',M),
     '05': ('A','大森','大森','大森'), '06': ('A','大森','大森',M),
     '07': ('A','利田','利田','利田'), '08': ('A','利田','利田',M),
     '09': ('A','上段','上段','上段'), '10': ('A','上段','上段',M), '11': ('B','上段','上段',M),
     '12': ('A','新川','新川','新川'), '13': ('B','高野','高野','高野'), '14': ('B','高野','高野',M),
     '15': ('B','下段','下段','下段'), '16': ('B','下段','下段',M),
     '17': ('B','立山','立山','立山'), '18': ('B','立山','立山',M), '19': ('B',None,None,None)}
REC = {'beverage_can','glass_bottle','pet_bottle','spray_can','hazardous'}
ok = ng = 0; bad = []
for course, v in pr.items():
    k, p, r, f = C[course]
    for d, c in cal.items():
        exp = set()
        if k and k in c['kanen']: exp.add('burnable')
        if p and p in c['pura']: exp |= {'plastic','paper'}  # プラ欄が「収集休」の日は pura が空
        if c['head'] == 'リサイクル' and not c['kyu'] and r and r in c['head_areas']: exp |= REC
        if c['head'] == '不燃物・小型家電' and f and ((f == M and '毎月収集地区' in c['head_areas']) or f in c['head_areas']): exp.add('non_burnable')
        got = set(v['cal'].get(d, []))
        if exp == got: ok += 1
        else: ng += 1; bad.append((course, d, sorted(exp-got), sorted(got-exp)))
print('一致', ok, '不一致', ng)
for b in bad[:60]: print(' ', *b)
