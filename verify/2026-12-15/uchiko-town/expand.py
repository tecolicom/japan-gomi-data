#!/usr/bin/env python3
"""parse_tables.py の読み (tables.json) → 地区のまとまりごとに 2026-01-01〜12-31 の全日へ展開。

地区のまとまり (ATOMS) は、5 本の PDF の「生ごみ」「燃えるごみ」「資源ごみ、燃えないごみ」の
対象地区の欄を私が読んで、表どうしの交わりを手で書いたもの (PR の course は見ていない)。
各まとまりが使う行・表は index で指し、その行の文字に目印の語があることを assert する。
使い方: python3 -I expand.py tables.json mine.json
"""
import sys, json, re, datetime as dt

WD = '月火水木金土日'
Y = 2026
KEY = {'古紙': 'koshi', '空き缶': 'kan', '空きびん、ペットボトル白色トレイ、布・古着': 'bin_pet_tray_nuno', '燃えないごみ': 'moenai'}

def nth_weekday(y, m, n, wd):
    d = dt.date(y, m, 1)
    d += dt.timedelta((wd - d.weekday()) % 7 + 7 * (n - 1))
    assert d.month == m
    return d

# (id, 区域, 生ごみ行, 燃えるごみ行, 資源の表, 目印)  行・表は PDF ごとの 0 始まり index。None = その収集なし
ATOMS = {
 'uchiko': [
  ('u-A', ['1区', '2区', '3区', '4区', '5区（中町通り沿い）', '12区', '13区', '14区', '15区', '16区', '17区', '18区', '19区', '20区'], 0, 2, 0),
  ('u-20x', ['20区の元・堀川医院の道路向かいの収集場所'], 0, 3, 0),   # (注) 生ごみ A・燃えるごみ B
  ('u-B', ['5区（中町通り沿い以外）', '6区', '7区', '8区', '9区', '10区', '11区'], 1, 3, 0),
  ('u-21', ['21区'], 1, 3, 1),
  ('u-22', ['22区'], None, 4, 2),
 ],
 'uchikohigashi': [
  ('h-1', ['松尾（生ごみ収集区域）', '田中', '護国', '岡', '大岡'], 0, 1, 0),
  ('h-2', ['立川（立川中央国道56号沿い以外）', '満穂（論田・河内・石畳）'], None, 2, 1),
  ('h-3', ['長田'], None, 3, 2),
  ('h-4', ['富中', '富長'], None, 4, 1),
  ('h-5', ['松尾（生ごみ収集区域以外）'], None, 5, 1),
  ('h-6', ['立川（立川中央国道56号沿い）', '宿茂'], None, 5, 0),
 ],
 'oze': [
  ('z-1', ['大瀬自治会（本町1［高中を除く］）', '大瀬自治会（本町2）', '大瀬自治会（本町3）', '大瀬自治会（乙成）'], None, 0, 0),
  ('z-2', ['和田自治会（北深・小貝谷を除く）', '川登自治会（路木）', '川登自治会（川登）', '川登自治会（梅津）'], None, 0, 1),
  ('z-3', ['大瀬自治会（本町1［高中］）', '大瀬自治会（中野）', '大瀬自治会（江子）', '村前自治会', '川登自治会（今岡）'], None, 1, 1),
  ('z-4', ['大瀬自治会（大久保）', '大瀬自治会（鵜川）', '程内自治会'], None, 2, 1),
  ('z-5', ['和田自治会（小貝谷）'], None, 3, 1),
  ('z-6', ['和田自治会（北深）'], None, 3, 2),
  ('z-7', ['池田自治会'], None, 4, 3),
 ],
 'ikazaki': [
  ('i-1', ['龍王自治会', '新町自治会', '中央自治会', '神南自治会（神南以外）'], None, 0, 0),
  ('i-2', ['平岡自治会', '東沖自治会', '西沖自治会', '柿原自治会', '重松自治会（駄場）', '宿福自治会（福岡以外）', '御祓自治会（御祓団地）'], None, 1, 1),
  ('i-3', ['神南自治会（神南）'], None, 2, 0),   # (注) 燃えるごみ 山間部・資源 五十崎側
  ('i-4', ['重松自治会（上重松）', '重松自治会（下重松）', '重松自治会（亀井）', '重松自治会（池窪）', '宿福自治会（福岡）', '御祓自治会（御祓団地以外）'], None, 2, 1),
 ],
 'oda': [
  ('o-1', ['上川', '中川', '本川'], None, 0, 0),
  ('o-2', ['平野', '小田'], None, 0, 1),
  ('o-3', ['南山'], None, 1, 1),
  ('o-4', ['寺村', '立石', '吉野川', '中田渡', '上田渡', '臼杵'], None, 1, 2),
 ],
}

def weekly_dates(row, log):
    wds = [WD.index(w) for w in re.findall(r'([月火水木金土日])曜日', row['weekdays'])]
    assert wds and row['weekdays'] == '・'.join(WD[w] + '曜日' for w in wds), row
    skips = [dt.date(Y, int(m), int(d)) for m, d in re.findall(r'(\d+)月(\d+)日', row['skip'])]
    assert re.sub(r'\d+月\d+日', '', row['skip']) in ('', '・'), row
    for s in skips:
        assert s.weekday() in wds, ('収集しない日がその曜日でない', row, s)
    # その曜日に当たる 1/1・1/2・1/3・5/5・8/15・12/31 が「収集しない日」に全部書かれているか (参考)
    rest = [dt.date(Y, 1, 1), dt.date(Y, 1, 2), dt.date(Y, 1, 3), dt.date(Y, 5, 5), dt.date(Y, 8, 15), dt.date(Y, 12, 31)]
    exp = sorted(d for d in rest if d.weekday() in wds)
    if exp != sorted(skips):
        log.append(('休業日と収集しない日の違い', row['area'], [str(d) for d in exp], [str(d) for d in skips]))
    out = []
    d = dt.date(Y, 1, 1)
    while d.year == Y:
        if d.weekday() in wds and d not in skips:
            out.append(d)
        d += dt.timedelta(1)
    return out, skips

def main(src, out):
    T = json.load(open(src))
    log, dev = [], []
    res = {}
    for pdf, atoms in ATOMS.items():
        t = T[pdf]
        used_w, used_r = set(), set()
        # 資源の表: 規則 (第n曜日) と実日付の突き合わせ
        rtabs = []
        for ti, tab in enumerate(t['resource']):
            cal = {}
            for kind, r in tab['rows'].items():
                for m, day in enumerate(r['days'], start=1):
                    d = dt.date(Y, m, day)          # 無い日付なら throw
                    rule = nth_weekday(Y, m, r['nth'], WD.index(r['wd']))
                    red = [kind, m, day] in [x[:3] for x in tab['red']]
                    if d != rule:
                        dev.append((pdf, ti, kind, str(rule), str(d), WD[d.weekday()], '赤字' if red else '黒字!'))
                        assert red, ('規則からずれた日が赤字でない', pdf, kind, d)
                    else:
                        assert not red, ('赤字なのに規則どおり', pdf, kind, d)
                    cal.setdefault(d, []).append(KEY[kind])
            assert len(cal) == 48
            rtabs.append(cal)
        for aid, areas, nama, moeru, rtab in atoms:
            cal = {}
            notes = []
            if nama is not None:
                row = t['weekly'][nama]; assert row['section'] == '生ごみ'
                ds, sk = weekly_dates(row, log); used_w.add(nama)
                for d in ds: cal.setdefault(d, []).append('namagomi')
            row = t['weekly'][moeru]; assert row['section'] == '燃えるごみ'
            ds, sk = weekly_dates(row, log); used_w.add(moeru)
            for d in ds: cal.setdefault(d, []).append('moeru')
            for d, ks in rtabs[rtab].items(): cal.setdefault(d, []).extend(ks)
            used_r.add(rtab)
            res[aid] = {'pdf': pdf, 'areas': areas, 'rows': [nama, moeru, rtab],
                        'cal': {str(d): sorted(ks) for d, ks in sorted(cal.items())}}
        assert used_w == set(range(len(t['weekly']))), (pdf, used_w)
        assert used_r == set(range(len(t['resource']))), (pdf, used_r)
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print('まとまり', len(res), '区域', sum(len(v['areas']) for v in res.values()),
          '収集日', sum(len(v['cal']) for v in res.values()), '(日付,品目)', sum(len(k) for v in res.values() for k in v['cal'].values()))
    print('規則 (第n曜日) からずれた日:', len(dev))
    for x in dev: print('  ', *x)
    seen = set()
    for x in log:
        k = json.dumps(x, ensure_ascii=False)
        if k not in seen: seen.add(k); print('  ', *x)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
