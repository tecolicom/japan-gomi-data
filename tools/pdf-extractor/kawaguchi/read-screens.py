#!/usr/bin/env python3
# 川口市 2027年版カレンダーの本体を、画面の画像の色から読む。
#
# 2027年版は PDF を手元へ保存できない環境で収録したので、テキスト層ではなく、ブラウザで開いた
# 各ページの画像 (925x1299 px) を読んだ。マスは印の色 (●・▲) と地色 (びん・金属・ペット) で決まり、
# 色と品目の対応はページ右上の凡例にある。文字は読まない。
#
#   python3 read-screens.py 画像のフォルダ > grid.txt
#
# 画像は <地区>-<1|2>.png。出力は 2027.yaml の grid と同じ書き方:
#   G=●一般・有害 P=▲プラ B=びん・飲料かん M=金属・紙 T=ペット・繊維 .=空欄 x=色の無いマスに字がある
import calendar, sys
from PIL import Image

YEAR = 2027
COLS = [(48, 71, 74, 171), (199, 222, 225, 322), (325, 348, 351, 448),
        (476, 499, 502, 599), (602, 625, 628, 725), (753, 776, 779, 876)]  # 曜日の列, 品目の列
TOP, PITCH = (261.5, 263.0), 27.72  # 1日のマスの上端 (ページごと) と行の高さ
MARK = {'G': ((224, 70, 150), .04), 'P': ((245, 130, 60), .02)}
FILL = {'B': (0, 76, 140), 'M': (255, 232, 155), 'T': (97, 170, 107)}


def pixels(im, box):
    return [im.getpixel((x, y)) for x in range(box[0], box[2]) for y in range(box[1], box[3])]


def share(px, color):
    return sum(sum(abs(a - b) for a, b in zip(p, color)) < 68 for p in px) / len(px)


def main():
    for n in range(1, 19):
        print(f'  {n}:')
        for page in (0, 1):
            im = Image.open(f'{sys.argv[1]}/{n}-{page + 1}.png').convert('RGB')
            if im.size != (925, 1299):
                raise SystemExit(f'{n}-{page + 1}: 画像の大きさが違う {im.size}')
            for c, (a, b, l, r) in enumerate(COLS):
                month, days = page * 6 + c + 1, []
                for d in range(1, calendar.monthrange(YEAR, page * 6 + c + 1)[1] + 1):
                    y = TOP[page] + PITCH * (d - 1)
                    mark = pixels(im, (a, int(y + 1), b, int(y + PITCH - 1)))
                    cell = pixels(im, (l, int(y + 4), r, int(y + PITCH - 3)))
                    s = ''.join(k for k, (col, t) in MARK.items() if share(mark, col) > t)
                    fills = {k: share(cell, col) for k, col in FILL.items()}
                    if any(.05 < v <= .4 for v in fills.values()):
                        raise SystemExit(f'{n} {month}/{d}: 地色を決められない {fills}')
                    s += ''.join(k for k, v in fills.items() if v > .4)
                    if not any(v > .4 for v in fills.values()) and sum(sum(p) < 330 for p in cell) / len(cell) > .004:
                        s += 'x'
                    days.append(s or '.')
                print(f"    {month}: {' '.join(days)}")


main()
