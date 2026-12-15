#!/usr/bin/env python3
"""PDF 版の読み (cal.json) とテキスト版の読み (txt.json) を全日で比べ、収録期間の全日展開 mine.json を作る。

使い方: python3 -I expand.py cal.json txt.json mine.json

- 2 つの読みの食い違いを全部挙げる (9 月〜3 月の 212 日 × 24)
- 曜日の規則との突き合わせ: 日付で書かれた区分の曜日、祝日・㊡ の日の扱い
- mine.json: {No: {"cal": {日付: [種別キー]}, "conflict": {日付: {"pdf": [...], "txt": [...]}}}} (2026-10-01〜2027-03-31)
  種別キーへの対応 (PDF 版 2 ページ目の分別の表と taxonomy.yaml / schema/categories.yaml を読んで決めた):
    可燃 burnable / プラ容器 plastic / 不燃 non_burnable / 紙・衣類等 paper_cloth /
    資源 = ガラスびん・ペットボトル・空き缶・危険・有害ごみ → glass_bottle, pet_bottle, beverage_can, hazardous /
    富士見地区: かん beverage_can / ペット pet_bottle / びん glass_bottle + hazardous (2 ページ目「危険・有害ごみ 富士見地区はびんの日」)
"""
import sys, json, datetime

KEY = {
    '可燃': ['burnable'], 'プラ容器': ['plastic'], '不燃': ['non_burnable'], '紙衣類': ['paper_cloth'],
    '資源': ['glass_bottle', 'beverage_can', 'pet_bottle', 'hazardous'],
    '資源と紙衣類': ['glass_bottle', 'beverage_can', 'pet_bottle', 'hazardous', 'paper_cloth'],
    'かん': ['beverage_can'], 'ペット': ['pet_bottle'], 'びん': ['glass_bottle', 'hazardous'],
}
# 国民の祝日・振替休日 (内閣府の暦。2026-09〜2027-03)
HOL = {'2026-09-21': '敬老の日', '2026-09-22': '国民の休日', '2026-09-23': '秋分の日', '2026-10-12': 'スポーツの日',
       '2026-11-03': '文化の日', '2026-11-23': '勤労感謝の日', '2027-01-01': '元日', '2027-01-11': '成人の日',
       '2027-02-11': '建国記念の日', '2027-02-23': '天皇誕生日', '2027-03-21': '春分の日', '2027-03-22': '振替休日'}
W = '月火水木金土日'

cal = json.load(open(sys.argv[1]))
txt = json.load(open(sys.argv[2]))
assert sorted(cal) == sorted(txt) and len(cal) == 24
mine = {}
ndiff = 0
ncell = 0
for n in sorted(cal, key=int):
    assert sorted(cal[n]) == sorted(txt[n]) and len(cal[n]) == 212
    out = {'cal': {}, 'conflict': {}}
    for d in sorted(cal[n]):
        p = cal[n][d]
        pl = [] if p in (None, '㊡') else [p]
        tl = txt[n][d]
        assert len(tl) <= 1, (n, d, tl)  # テキスト版で 1 日に 2 区分は無い
        ncell += 1
        if pl != tl:
            ndiff += 1
            print('PDF↔テキスト 食い違い No.%s %s(%s): PDF %s / テキスト %s' % (n, d, W[datetime.date.fromisoformat(d).weekday()], p, tl))
        if d >= '2026-10-01':
            if pl != tl:
                out['conflict'][d] = {'pdf': sum((KEY[x] for x in pl), []), 'txt': sum((KEY[x] for x in tl), [])}
            elif pl:
                out['cal'][d] = sorted(KEY[pl[0]])
    mine[n] = out
print('比べたマス', ncell, '食い違い', ndiff)

# ㊡ の日 (PDF)
kyu = {}
for n in cal:
    for d, v in cal[n].items():
        if v == '㊡':
            kyu.setdefault(d, []).append(n)
print('㊡ の日:', {d: len(v) for d, v in sorted(kyu.items())})
# 祝日の扱い: 祝日に収集の札がある (PDF)
for d, name in sorted(HOL.items()):
    wd = W[datetime.date.fromisoformat(d).weekday()]
    got = {}
    for n in cal:
        v = cal[n][d]
        got[v] = got.get(v, 0) + 1
    print('祝日', d, wd, name, got)
# 年末年始
for d in ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']:
    got = {}
    for n in cal:
        got[cal[n][d]] = got.get(cal[n][d], 0) + 1
    print('年末年始', d, W[datetime.date.fromisoformat(d).weekday()], got)
# 規則: 区分ごとの曜日 (PDF)。㊡ と重なって消えた日 = 曜日と週の並びから見て抜けている日
for n in sorted(cal, key=int):
    by = {}
    for d, v in cal[n].items():
        if v and v != '㊡':
            by.setdefault(v, set()).add(datetime.date.fromisoformat(d).weekday())
    s = ' '.join('%s=%s' % (k, ''.join(W[i] for i in sorted(v))) for k, v in sorted(by.items()))
    # 可燃: 曜日どおりで抜けるのは㊡だけか
    wds = by['可燃']
    miss = [d for d in cal[n] if datetime.date.fromisoformat(d).weekday() in wds and cal[n][d] != '可燃']
    print('No.%s %s / 可燃の曜日で可燃でない日: %s' % (n, s, [(d, cal[n][d]) for d in miss]))
json.dump(mine, open(sys.argv[3], 'w'), ensure_ascii=False, indent=0, sort_keys=True)
