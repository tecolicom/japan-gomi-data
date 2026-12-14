# 南砺市 R8 の独自モデル。地域カレンダー PDF の文字レイヤ (parse_cal.py / parse_fukumitu.py の出力)、
# 井口のセル色 (inokuti_colors.py)、表の画像読み (地区→曜日・グループ) から、単位ごとの年間収集日を作る。
# グループ: B=燃える, N=燃えない, R=資源 (びん・缶・ペット・紙製容器), P=プラ
import json, sys, datetime as dt, unicodedata
D = sys.argv[1]  # 作業ディレクトリ (cal_*.json などがある所)
S, E = dt.date(2026, 4, 1), dt.date(2027, 3, 31)
days = [S + dt.timedelta(i) for i in range((E-S).days+1)]
WD = {'月': 0, '火': 1, '水': 2, '木': 3, '金': 4, '土': 5, '日': 6}
def cal(n): return {dt.date.fromisoformat(k): [unicodedata.normalize('NFKC', x) for x in v] for k, v in json.load(open(f'{D}/cal_{n}.json'))['cells'].items()}
def off(c): return {d for d, v in c.items() if '収集休み' in v}
def nth(d): return (d.day-1)//7+1
units = {}; area = {}
def add(u, d, *g): units.setdefault(u, {}).setdefault(str(d), set()).update(g)
def burn(u, wds, offs, extra=(), drop=()):
    for d in days:
        if (d.weekday() in [WD[w] for w in wds] and d not in offs and d not in drop) or d in extra: add(u, d, 'B')
    units.setdefault(u, {})
def labels(c, region, table):
    # table: ラベル → [(unit, groups)]
    for d, v in c.items():
        for x in v:
            for part in x.split('/'):
                part = part.replace('・Bプラ', '|Bプラ').replace('・Aプラ', '|Aプラ')
                for q in part.split('|'):
                    if q in table:
                        for u, g in table[q]: add(u, d, *g)
# ---- 城端 (燃: 青=月木, 赤=火金。不燃・資源: 1/2 は別日、A-D は同日+プラのみ日)
c = cal('jyouhana'); o = off(c)
G = ['1', '2', 'A', 'B', 'C', 'D', 'X']
for col, wds in (('ao', '月木'), ('aka', '火金')):
    for g in G: burn(f'johana-{col}-{g}', wds, o)
tab = {}
for g in '12':
    tab[f'不{g}'] = [(f'johana-{col}-{g}', 'N') for col in ('ao', 'aka')]
    tab[f'資{g}'] = [(f'johana-{col}-{g}', 'RP') for col in ('ao', 'aka')]
for g in 'ABCD':
    tab[g] = [(f'johana-{col}-{g}', 'NRP') for col in ('ao', 'aka')]
    tab[f'{g}プラ'] = [(f'johana-{col}-{g}', 'P') for col in ('ao', 'aka')]
labels(c, 'johana', tab)
for a, u in {
    # 青 (月木)
    '大宮野': 'ao-1', '西上（本通り・北）': 'ao-1', '西下（本通り）': 'ao-1', '大工町（本通り）': 'ao-1', '新町（本通り）': 'ao-1',
    '出丸': 'ao-1', '東下': 'ao-1', '東上': 'ao-1', '東新田': 'ao-1', '南町': 'ao-1', '川島': 'ao-1', '泉沢団地': 'ao-1',
    '西上（本通り・南）': 'ao-2',
    '理休@A': 'ao-A', '理休@C': 'ao-C',
    '上見': 'ao-B', '大鋸屋': 'ao-B', '上原': 'ao-B', '瀬戸': 'ao-B', '塔尾': 'ao-B', '中尾': 'ao-B', '盛新': 'ao-B', '南原': 'ao-B', '大谷島': 'ao-B',
    '打尾': 'ao-C', '蓑谷': 'ao-C', '林道': 'ao-C',
    '西明': 'ao-D', '東西原': 'ao-D', '細野': 'ao-D', '次郎丸': 'ao-D', '吉松': 'ao-D', '長楽寺': 'ao-D',
    # 赤 (火金)
    '西上（本通り除く・北）': 'aka-1', '西下（本通り除く）': 'aka-1', '末広町': 'aka-1', '北陸病院官舎': 'aka-1',
    '金戸（団地除く）': 'aka-2', '野下': 'aka-2', '西上（本通り除く・南）': 'aka-2', '西新田': 'aka-2', '栄町': 'aka-2',
    '大窪': 'aka-A', '国広': 'aka-A', '是安': 'aka-A', '千福': 'aka-A', '西原': 'aka-A', '野口': 'aka-A', '信末': 'aka-A', '細木@A': 'aka-A', '金戸団地': 'aka-A', '京塚': 'aka-A',
    '野田': 'aka-B', '泉沢（泉沢団地除く）': 'aka-C', '細木@C': 'aka-C', '北野': 'aka-D',
    '今町': 'aka-X', 'なんと城信前通り': 'aka-X', '西横町': 'aka-X'}.items():
    area[('johana', a)] = 'johana-' + u
# ---- 平・上平
c = cal('tairakamitaira'); o = off(c)
burn('taira', '月木', o, extra={dt.date(2026, 5, 6)}, drop={dt.date(2026, 5, 7)})  # ★7日の平地域可燃は6日
burn('kamitaira', '火金', o)
labels(c, 'tk', {'平不': [('taira', 'NR')], '平資': [('taira', 'RP')], '平プラ': [('taira', 'P')],
                 '上平不': [('kamitaira', 'NR')], '上平資': [('kamitaira', 'RP')], '上平プラ': [('kamitaira', 'P')]})
area[('taira', '平地域（上梨・田向を除く）')] = 'taira'
for a in ('上梨', '田向', '上平地域'): area[('kamitaira', a)] = 'kamitaira'
# ---- 利賀 (プラはカレンダーに書かれず、表の 第1・3水 (A) / 第2・4水 (B))
c = cal('toga'); o = off(c)
burn('toga-A', '月木', o); burn('toga-B', '火金', o)
labels(c, 'toga', {'不A': [('toga-A', 'N')], '資A': [('toga-A', 'R')], '不B': [('toga-B', 'N')], '資B': [('toga-B', 'R')]})
for d in days:
    if d.weekday() == 2 and nth(d) in (1, 3): add('toga-A', d, 'P')
    if d.weekday() == 2 and nth(d) in (2, 4): add('toga-B', d, 'P')
for a in '大豆谷 北豆谷 高沼 北原 長崎 下原 谷内 入谷 島地 中村 上百瀬'.split(): area[('toga', a)] = 'toga-A'
for a in '大勘場 千束 中口 阿別当 坂上 上畠 細島 利賀上村 利賀下村 岩渕 北島'.split(): area[('toga', a)] = 'toga-B'
# ---- 井波
c = cal('inami'); o = off(c)
for wds, k in (('月木', 'moth'), ('火金', 'tufr'), ('水土', 'wesa')):
    for g in 'AB': burn(f'inami-{k}-{g}', wds, o)
labels(c, 'inami', {'A': [(f'inami-{k}-A', 'NRP') for k in ('moth', 'tufr', 'wesa')], 'B': [(f'inami-{k}-B', 'NRP') for k in ('moth', 'tufr', 'wesa')],
                    'Aプラ': [(f'inami-{k}-A', 'P') for k in ('moth', 'tufr', 'wesa')], 'Bプラ': [(f'inami-{k}-B', 'P') for k in ('moth', 'tufr', 'wesa')]})
for k, g, s in (('moth', 'A', '八日町 上新町 中新町 下新町１区 下新町２区 下新町３区 藤橋 三日町 畑方 山見町並'),
                ('moth', 'B', '清玄寺 連代寺 志観寺 坪野 山斐 岩屋 飛騨屋 井波軸屋 安室 清水明 高屋 専勝寺'),
                ('tufr', 'A', '今町１区 今町２区 今町３区 今町４区 末広町 木崎野町 北新町 北川 六日町'),
                ('tufr', 'B', 'ビレッジハウス高瀬'),
                ('wesa', 'A', '山下 栄町 栄町住宅 ビレッジハウス井波 東町 松島 五領島 上山見 山見住宅 下山見 京願町'),
                ('wesa', 'B', '院瀬見 東城寺 谷 南山見新 戸板 里領 川原崎 沖 野能原 神子畑 勧学院 大宮司 愛農 信農 三清東')):
    for a in s.split(): area[('inami', unicodedata.normalize('NFKC', a))] = f'inami-{k}-{g}'
# ---- 井口 (セル色: 橙=燃える, 青=プラのみ, 緑=燃えない・資源 (紙・プラ含む))
col = json.load(open(f'{D}/col_inokuti.json'))
for k, v in col.items():
    d = dt.date.fromisoformat(k)
    if 'orange' in v: add('inokuchi', d, 'B')
    if 'blue' in v: add('inokuchi', d, 'P')
    if 'green' in v: add('inokuchi', d, 'N', 'R', 'P')
area[('inokuchi', '井口地域')] = 'inokuchi'
# ---- 福野 (燃: 地区名一覧の曜日。A=中部・東部・高瀬、B=北部・南部・西部・安居。二日町は備考で福野二日町と合同 (A))
c = cal('fukuno'); o = off(c)
FK = {  # (行政区, 曜日, グループ)
    'A': [('御蔵町', '月水金'), ('御蔵町', '日火木'), ('もみじの団地', '月水金'), ('上浦町', '月水金'), ('下浦町', '月水金'), ('四区町', '月水金'),
          ('松原団地', '月水金'), ('松原本町', '月水金'), ('辰巳町', '月水金'), ('東横町', '月水金'), ('中横町', '月水金'), ('西横町', '月水金'),
          ('西横町', '日火木'), ('福野二日町', '月木'), ('上町', '日火木'), ('七ツ屋', '日火木'), ('七ツ屋', '月水金'), ('七ツ屋', '火金'),
          ('福野南町', '日火木'), ('福野南町', '日水'), ('駅前通り', '日火木'), ('駅前住宅', '日火木'), ('西新町', '日火木'), ('福野東新町', '日火木'),
          ('二日町', '火金'), ('二日町', '日水'),
          ('高堀', '火金'), ('上野', '火金'), ('野尻野', '火金'), ('松原', '火金'), ('年代', '日水'), ('百町', '日水'), ('苗島', '日水'), ('焼野', '日水'),
          ('福野軸屋', '日水'), ('野新', '日水'),
          ('三清西', '火金'), ('森清', '火金'), ('安清', '火金'), ('江田', '火金'), ('雨潜', '火金'), ('野原', '火金')],
    'B': [('野尻古村', '火金'), ('野尻古村', '日水'), ('野尻川原', '火金'), ('野尻川原', '日水'), ('本江', '日水'), ('若竹町', '日水'), ('上津', '日水'),
          ('柴田屋', '日火'), ('柴田屋', '月木'), ('柴田屋', '水金'), ('ビレッジハウスしばたや', '日水'), ('柴田屋団地', '日水'), ('旅川団地', '日水'),
          ('高儀', '火金'), ('高儀', '月水金'), ('長源寺', '火金'), ('川除新', '火金'), ('岩武新', '火金'), ('岩武新', '日水'),
          ('広安', '火金'), ('田屋', '火金'), ('石田', '火金'), ('八塚', '日水'), ('寺家', '火金'), ('院林', '月木'), ('院林', '火金'), ('院林', '日水'),
          ('ビレッジハウス福野', '火金'), ('布袋', '火金'), ('森', '火金'), ('三ツ屋', '火金'), ('桐木', '火金'), ('前田', '月木'), ('晩田', '月木'),
          ('梅ヶ島', '月木'), ('梅ヶ島団地', '月木'), ('下吉江', '火金'), ('田尻', '火金'), ('新邸', '火金'), ('上川崎', '月木'), ('安居', '月木')]}
multi = {}
for g, rows in FK.items():
    for a, w in rows: multi[a] = multi.get(a, 0) + 1
for g, rows in FK.items():
    for a, w in rows:
        u = f'fukuno-{w}-{g}'
        burn(u, w, o)
        area[('fukuno', f'{a}（{"・".join(w)}）' if multi[a] > 1 else a)] = u
labels(c, 'fukuno', {'A': [(u, 'NRP') for u in units if u.startswith('fukuno-') and u.endswith('-A')],
                     'B': [(u, 'NRP') for u in units if u.startswith('fukuno-') and u.endswith('-B')],
                     'Aプラ': [(u, 'P') for u in units if u.startswith('fukuno-') and u.endswith('-A')],
                     'Bプラ': [(u, 'P') for u in units if u.startswith('fukuno-') and u.endswith('-B')]})
# ---- 福光 (燃: 月木/火金、休止日は表。不燃・資源は下段 2 表の日付)
c = cal('fukumitu'); o = off(c)
ft = json.load(open(f'{D}/fm_tables.json'))
def fm(u, wds, rowR, rowN, kindR, kindN):
    burn(u, wds, o)
    for d in ft[rowR]['dates']: add(u, d, *kindR)
    for d in ft[rowN]['dates']: add(u, d, *kindN)
# 表0 (違う地区): 行 0-1 月, 2-3 火, 4-5 水, 6-7 木, 8-9 金。表1 (同じ地区): 10-11 南蟹谷 … 28-29 山田
dw = ['MO', 'TU', 'WE', 'TH', 'FR']
for i, w in enumerate(dw):
    for bw in ('月木', '火金'):
        fm(f'fukumitsu-{bw}-d-{w}', bw, 2*i, 2*i+1, 'RP', 'N')
same = ['南蟹谷', '吉江', '石黒', '太美山', '西太美', '東太美', '広瀬', '北山田', '広瀬舘', '山田']
sburn = {'南蟹谷': '月木', '石黒': '月木', '広瀬': '月木', '広瀬舘': '月木', '西太美': '月木', '太美山': '月木',
         '東太美': '火金', '山田': '火金', '北山田': '火金', '吉江': '火金'}
for i, n in enumerate(same):
    fm(f'fukumitsu-s-{n}', sburn[n], 10+2*i, 11+2*i, 'NRP', 'P')
    area[('fukumitsu', n + '地区')] = f'fukumitsu-s-{n}'
# 違う地区の町と燃える曜日。燃えるごみの表に無い町は、属する地区 (同じ地区の表の「…を除く」) の曜日 → 推測
FD = {'MO': [('観音町', '月木'), ('西町住宅', '月木?西町とみなす'), ('栄町（桑木団地）', '火金'), ('宮脇町', '火金'), ('荒木町', '火金?吉江')],
      'TU': [('東町', '月木'), ('川原町', '月木'), ('東新町', '月木'), ('新町', '月木'), ('味噌屋町', '月木'), ('高宮', '火金?吉江'), ('白鷺団地', '火金?北山田'), ('旭ヶ丘', '火金?山田')],
      'WE': [('中央通り', '月木'), ('寺町', '月木'), ('旭町', '月木'), ('西町', '月木'), ('神田町', '月木')],
      'TH': [('西町（一部）', '月木'), ('荒町', '火金'), ('栄町', '火金'), ('中荒町', '火金'), ('五宝町', '火金'), ('荒木', '火金?吉江'), ('角田町', '火金?吉江'), ('角田', '火金?吉江'), ('遊部住宅', '火金?吉江')],
      'FR': [('本町', '月木'), ('天神町', '火金'), ('ビレッジハウス福光', '月木?広瀬'), ('幸町', '月木?広瀬')]}
guess = []
for w, rows in FD.items():
    for a, b in rows:
        area[('fukumitsu', a)] = f'fukumitsu-{b[:2]}-d-{w}'
        if '?' in b: guess.append((a, b))
out = {u: {d: sorted(g) for d, g in sorted(v.items())} for u, v in units.items()}
json.dump({'units': out, 'area': {f'{r}|{a}': u for (r, a), u in area.items()}, 'guess_fukumitsu': guess}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
print(len(out), 'units', len(area), 'areas')
