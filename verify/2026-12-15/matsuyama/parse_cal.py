#!/usr/bin/env python3 -I
"""地区別ごみカレンダー PDF (dump_chars.py の JSON) → 日付ごとのマスの文字。
PR の書き起こし・生成器を見ずに書いた独立の読み。

読み方: 12pt の赤い「日」(曜日見出し) 12 個を月の枠の原点にする (左上から 4,5,…,12,1,2,3 月)。
枠の中の文字を、フォントではなく位置で分ける:
  - 行の上端 (見出し +17.3pt、行送り 37.9pt) から ±3pt にある 20pt の数字、-7〜+14pt にある 10pt の GothicMB101Pro-Bold の数字 = 日付
  - それ以外 = マスの文字 (品目)。列は曜日見出しの中心 ±16pt、行は y で決める
日付の数字が暦 (その月の曜日の並び) と全部一致しなければ止まる。
6 週目は 5 段目のマスを割って 2 日入る (上段左が d、下段右が d+7。10pt の数字)。その中の 5pt の文字は真上の日付に結ぶ。
使い方: python3 -I parse_cal.py <chars のディレクトリ> cells.json
"""
import sys, os, json, glob, datetime, collections

ROW0, PITCH, COLW = 17.3, 37.9, 32.0
MONTHS = [(2026, m) for m in range(4, 13)] + [(2027, 1), (2027, 2), (2027, 3)]
WHITE = [1.0, 1.0, 1.0]

def parse(path):
    d = json.load(open(path))
    chars = [c for c in d['chars'] if c['text'].strip()]
    heads = [c for c in chars if abs(c['size'] - 12) < 0.1 and c['text'] == '日' and c['fill'] and c['fill'][0] > 0.8 and c['fill'][1] < 0.2
             and c['font'] == 'GothicMB101Pro-Bold' and 100 < c['top'] < 700 and c['x0'] < 960]
    assert len(heads) == 12, (path, len(heads))
    heads.sort(key=lambda c: (round(c['top'] / 50), c['x0']))
    # 年の表示と月の大きい数字も確かめる
    out = {}; notes = []; white_nondigit = 0
    for (y, m), h in zip(MONTHS, heads):
        xs = (h['x0'] + h['x1']) / 2; ht = h['top']
        # 曜日見出し 7 つが等間隔で並ぶことを確かめる
        wd = sorted([c for c in chars if abs(c['top'] - ht) < 0.5 and abs(c['size'] - 12) < 0.1 and xs - 5 < (c['x0'] + c['x1']) / 2 < xs + 6 * COLW + 5], key=lambda c: c['x0'])
        assert ''.join(c['text'] for c in wd) == '日月火水木金土', (path, m, [c['text'] for c in wd])
        for i, c in enumerate(wd):
            assert abs((c['x0'] + c['x1']) / 2 - (xs + i * COLW)) < 1.0
        # 月の大きい数字 (30pt、白抜き)
        big = sorted([c for c in chars if abs(c['size'] - 30) < 0.1 and ht - 40 < c['top'] < ht - 25 and xs - 20 < c['x0'] < xs + 40], key=lambda c: c['x0'])
        assert ''.join(c['text'] for c in big) == str(m), (path, m, [c['text'] for c in big])
        body = [c for c in chars if ht + 14 < c['top'] < ht + 203 and xs - 18 < (c['x0'] + c['x1']) / 2 < xs + 6 * COLW + 18]
        digs = []; labs = []
        for c in body:
            r = int((c['top'] - (ht + ROW0) + 8) // PITCH)
            dy = c['top'] - (ht + ROW0 + r * PITCH)
            assert 0 <= r <= 4, (path, m, c)
            if c['fill'] == WHITE:
                if not c['text'].isdigit(): white_nondigit += 1
                continue   # 日付の白い縁取り (同じ数字が同じ位置に色でもう 1 回ある)
            if c['text'].isdigit() and ((abs(c['size'] - 20) < 0.1 and -3 <= dy <= 3) or (abs(c['size'] - 10) < 0.1 and c['font'] == 'GothicMB101Pro-Bold' and -7 <= dy <= 14)):
                digs.append((r, c))
            else:
                labs.append((r, dy, c))
        # 日付: 同じ top・同じ大きさで隣り合う数字をつなぐ
        digs.sort(key=lambda rc: (rc[0], rc[1]['size'], round(rc[1]['top'] / 4), rc[1]['x0']))
        nums = []
        for r, c in digs:
            if nums and nums[-1]['r'] == r and abs(nums[-1]['top'] - c['top']) < 0.5 and abs(nums[-1]['size'] - c['size']) < 0.1 and 0 < c['x0'] - nums[-1]['lastx'] < 0.7 * c['size']:
                nums[-1]['t'] += c['text']; nums[-1]['lastx'] = c['x0']; nums[-1]['x1'] = c['x1']
            else:
                nums.append(dict(r=r, t=c['text'], x0=c['x0'], x1=c['x1'], lastx=c['x0'], top=c['top'], size=c['size'], fill=c['fill']))
        first = datetime.date(y, m, 1); w0 = (first.weekday() + 1) % 7
        ndays = (datetime.date(y + (m == 12), m % 12 + 1, 1) - first).days
        expect = {}
        for dd in range(1, ndays + 1):
            i = w0 + dd - 1; r, col = divmod(i, 7)
            expect[dd] = (min(r, 4), col, r == 5 or (r == 4 and dd + 7 <= ndays))
        got = {}
        for n in nums:
            dd = int(n['t']); cx = (n['x0'] + n['x1']) / 2
            col = round((cx - xs) / COLW)
            split = abs(n['size'] - 10) < 0.1
            assert dd in expect and dd not in got, (path, m, n)
            er, ec, esplit = expect[dd]
            assert (n['r'], ec, esplit) == (er, col if not split else ec, split), (path, m, n, expect[dd])
            if split: assert abs(cx - (xs + ec * COLW)) < 12, (path, m, n)
            else: assert abs(cx - (xs + ec * COLW)) < 2.5, (path, m, n, cx - (xs + ec * COLW))
            got[dd] = n
        assert sorted(got) == list(range(1, ndays + 1)), (path, m, sorted(set(expect) - set(got)))
        # マスの文字
        cellchars = collections.defaultdict(list)
        for r, dy, c in labs:
            cx = (c['x0'] + c['x1']) / 2
            if c['font'].startswith('TsukuGo') or c['size'] < 4.9 or (5.1 < c['size'] < 9.5 and not c['font'].startswith(('GothicMB101', 'UDShinGo'))):
                notes.append((m, r, round(c['top'], 1), round(c['x0'], 1), c['text'], c['font'], c['size'])); continue
            col = round((cx - xs) / COLW)
            assert 0 <= col <= 6 and abs(cx - (xs + col * COLW)) <= 16.0, (path, m, c)
            i = r * 7 + col - w0 + 1
            cands = [dd for dd in (i, i + 7) if dd in expect and expect[dd][:2] == (r, col)]
            assert cands, (path, m, 'マスに日付が無い', c)
            if len(cands) == 2:
                # 割ったマス: 10pt の日付の 9.7pt 下に 5pt の文字が付く。文字を真上の日付に結ぶ (1 つに決まらなければ止まる)
                hit = [dd for dd in cands if 4 < c['top'] - got[dd]['top'] < 14 and abs(cx - (got[dd]['x0'] + got[dd]['x1']) / 2) < 9]
                assert len(hit) == 1 and abs(c['size'] - 5) < 0.1, (path, m, c, cands)
                dd = hit[0]; relx = cx - (xs + col * COLW); rely = dy
                cellchars[dd].append((round(c['top'], 1), c['x0'], c['text'], c['font'], c['size'], round(relx, 1), round(rely, 1)))
            else:
                cellchars[cands[0]].append((round(c['top'], 1), c['x0'], c['text'], c['font'], c['size'], round(cx - (xs + col * COLW), 1), round(dy, 1)))
        for dd in range(1, ndays + 1):
            cs = sorted(cellchars.get(dd, []))
            lines = collections.OrderedDict()
            for c in cs: lines.setdefault(c[0], []).append(c)
            out[f'{y}-{m:02d}-{dd:02d}'] = dict(text='/'.join(''.join(c[2] for c in sorted(v, key=lambda c: c[1])) for v in lines.values()),
                                                fonts=sorted({(c[3], c[4]) for c in cs}), pos=sorted({(c[5], c[6]) for c in cs}),
                                                split=expect[dd][2], numfill=got[dd]['fill'])
    # 表題 (42.5pt) と凡例
    tl = collections.OrderedDict()
    for c in sorted([c for c in chars if c['size'] > 23 and c['top'] < 100 and c['x0'] < 300], key=lambda c: (round(c['top'] / 10), c['x0'])):
        tl.setdefault(round(c['top'] / 10), []).append(c['text'])
    title = '／'.join(''.join(v) for v in tl.values())   # 2 行の表題は「／」で行の境を残す
    return dict(title=title, days=out, notes=notes, white_nondigit=white_nondigit)

if __name__ == '__main__':
    src, outp = sys.argv[1], sys.argv[2]
    res = {}
    for f in sorted(glob.glob(os.path.join(src, '2026*.json'))):
        name = os.path.basename(f)[:-5]
        res[name] = parse(f)
        r = res[name]
        c = collections.Counter(v['text'] for v in r['days'].values())
        print(name, r['title'], len(r['days']), dict(c), 'white_nondigit', r['white_nondigit'], file=sys.stderr)
    json.dump(res, open(outp, 'w'), ensure_ascii=False)
