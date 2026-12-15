#!/usr/bin/env python3 -I
"""地区別 PDF の下半分「分け方・出し方」の枠の見出し (22.7pt) と、その下の収集日の規則の文 (11〜21pt の ShinGo 太字)
を読む。
暦のマスとは別の場所に書かれた規則 (「毎週月・木」「隔週の金曜日」「毎月の第2火曜日」など)。
使い方: python3 -I parse_rules.py <chars のディレクトリ> rules.json
"""
import sys, os, json, glob, unicodedata

def parse(path):
    chars = [c for c in json.load(open(path))['chars'] if c['text'].strip() and c['top'] > 880]
    tit = sorted([c for c in chars if abs(c['size'] - 22.68) < 0.3], key=lambda c: (round(c['top'] / 6), c['x0']))
    titles = []
    for c in tit:
        # 「紙　類」「缶　類」は字間が広い
        if titles and abs(titles[-1]['top'] - c['top']) < 3 and c['x0'] - titles[-1]['x1'] < 62 and int((c['x0'] - 22) // 161.5) == titles[-1]['panel']:
            titles[-1]['t'] += c['text']; titles[-1]['x1'] = c['x1']
        else:
            titles.append(dict(t=c['text'], x0=c['x0'], x1=c['x1'], top=c['top'], panel=int((c['x0'] - 22) // 161.5)))
    out = []
    for t in titles:
        px0 = 22 + t['panel'] * 161.5
        # 文字は PDF の描画順のまま読む (字詰めで x が前後するため。「6・9・12・3月」の「・」が「2」より左に来る)
        body = [c for c in chars if 11 <= c['size'] <= 21.5 and c['font'] in ('ShinGoPr6N-Bold', 'UDShinGoPr6N-Bold')
                and t['top'] + 20 < c['top'] < t['top'] + 62 and px0 < (c['x0'] + c['x1']) / 2 < px0 + 161.5]
        out.append((t['t'], unicodedata.normalize('NFKC', ''.join(c['text'] for c in body))))
    return out

if __name__ == '__main__':
    res = {}
    for f in sorted(glob.glob(os.path.join(sys.argv[1], '2026*.json'))):
        n = os.path.basename(f)[:-5]; res[n] = parse(f)
        print(n, res[n], file=sys.stderr)
    json.dump(res, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
