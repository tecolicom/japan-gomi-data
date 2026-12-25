"""高崎市の年間収集カレンダー (令和8年度) を読む。照合 (verify.mjs) 専用。

使い方: python cal_grid.py groups <pdf>   … 燃やせないごみ・資源物の日付表 (高崎・箕郷・群馬・榛名・吉井)
        python cal_grid.py kurabuchi <pdf> … 倉渕地域の日めくり型の表 (セルの塗りの色で読む)

groups: テキスト層の日の数字 (と「収集なし」) を行ごとに集め、12 か月ぶんずつに分ける。
  1 つのまとまり (曜日の組) は上の行 (1 回目) と下の行 (2 回目) の 2 行。
  高崎地域の版だけは町内会名と「1・3 月曜」の文字もテキスト層にあるので、行の範囲の文字も返す。
kurabuchi: 日の数字と曜日はテキスト、区の名前は図形 (文字として読めない) なので、
  可燃ごみ欄の塗り (桃 = 1・2・4・6区、水色 = 3・5・7・8区)・不燃ごみ欄の塗り (紫)・
  「資源物収集」の帯 (紺) を色で読む。
読めない形は止まる。
"""
import json
import re
import sys

import pdfplumber

MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]


def fail(msg):
    raise SystemExit(f"cal_grid.py: {msg}")


def groups(path):
    out = []
    with pdfplumber.open(path) as pdf:
        for pno, page in enumerate(pdf.pages):
            ws = page.extract_words(x_tolerance=1.5, extra_attrs=["size"])
            digits = [w for w in ws if re.fullmatch(r"\d{1,2}", w["text"])]
            # 日の数字の字の大きさ (24 個 = 1 まとまり以上あるもの。見出しや「1・3 月曜」の字は数が少ない)
            sizes = {round(w["size"], 1) for w in digits}
            sizes = {z for z in sizes if sum(1 for w in digits if round(w["size"], 1) == z) >= 24}
            nums = [w for w in digits if round(w["size"], 1) in sizes]
            # 「収集なし」は「収集」「なし」の 2 語に分かれることがある。「収集」の位置をマスの位置とする
            marks = [dict(w, text="収集なし") for w in ws if w["text"] in ("収集", "収集なし")]
            if not nums:
                continue
            # 行 (top が近いもの)
            cells = sorted(nums + marks, key=lambda w: (w["top"], w["x0"]))
            rows = []
            for w in cells:
                if rows and abs(rows[-1][0]["top"] - w["top"]) < 4:
                    rows[-1].append(w)
                else:
                    rows.append([w])
            # 「収集」「なし」は 2 段に組まれ、日の数字の行の上下にずれることがある。数字の行に寄せる
            num_rows = [r for r in rows if any(re.fullmatch(r"\d{1,2}", w["text"]) for w in r)]
            for r in rows:
                if r in num_rows:
                    continue
                if not all(w["text"] in ("収集", "収集なし") for w in r):
                    fail(f"{path} p{pno + 1}: 数字の無い行 {[w['text'] for w in r]}")
                for w in r:
                    near = min(num_rows, key=lambda nr: abs(nr[0]["top"] - w["top"]))
                    if abs(near[0]["top"] - w["top"]) > 12:
                        fail(f"{path} p{pno + 1}: 「収集なし」の行が分からない")
                    near.append(dict(w, text="収集なし"))
            # 月の列: 12 の倍数の個数がそろった行から列の中心を決める (吉井は 燃やせない と 資源物 の 24 列)
            xc = lambda w: (w["x0"] + w["x1"]) / 2
            centers = []
            for x in sorted(xc(w) for r in num_rows for w in r):
                if centers and x - centers[-1][-1] < 10:
                    centers[-1].append(x)
                else:
                    centers.append([x])
            centers = [sum(c) / len(c) for c in centers]
            ncol = len(centers)
            if ncol % 12:
                fail(f"{path} p{pno + 1}: 月の列が {ncol}")
            chunks = {}
            for r in num_rows:
                slots = {}
                for w in r:
                    i = min(range(ncol), key=lambda i: abs(centers[i] - xc(w)))
                    if abs(centers[i] - xc(w)) > 8 or i in slots:
                        fail(f"{path} p{pno + 1} y={r[0]['top']:.0f}: {w['text']} の月が分からない")
                    slots[i] = w
                ks = sorted({i // 12 for i in slots})
                for k in ks:
                    # 欠けたマス (文字が図形の「収集なし」) は None
                    days = [None if (w := slots.get(k * 12 + j)) is None or w["text"] == "収集なし" else int(w["text"]) for j in range(12)]
                    if sum(d is None for d in days) > 1:
                        fail(f"{path} p{pno + 1} y={r[0]['top']:.0f}: 欠けたマスが多い {days}")
                    chunks.setdefault(k, []).append({"top": min(w["top"] for w in r), "days": days})
            for k, rs in chunks.items():
                if len(rs) % 2:
                    fail(f"{path} p{pno + 1}: かたまり {k} の行が奇数 ({len(rs)})")
                for i in range(0, len(rs), 2):
                    a, b = rs[i], rs[i + 1]
                    for m, x, y in zip(MONTHS, a["days"], b["days"]):
                        if x is not None and y is not None and not x < y:
                            fail(f"{path} p{pno + 1}: {m}月 {x} と {y} の順が逆")
                    out.append({"page": pno + 1, "chunk": k, "top": a["top"], "bottom": b["top"],
                                "first": a["days"], "second": b["days"]})
            # 高崎地域の版: 行の範囲の文字 (町内会名・「1・3 月曜」) と燃やせるごみの曜日
            if sum("町(" in w["text"] for w in ws) >= 5:
                text = page.extract_text() or ""
                burn = re.findall(r"^([月火水木金])・([月火水木金])$", text, re.M)
                pg_groups = [g for g in out if g["page"] == pno + 1]
                x_date = min(r[0]["x0"] for r in num_rows)
                for i, g in enumerate(pg_groups):
                    lo = (pg_groups[i - 1]["bottom"] + g["top"]) / 2 if i else 150
                    hi = (g["bottom"] + pg_groups[i + 1]["top"]) / 2 if i + 1 < len(pg_groups) else g["bottom"] + 40
                    inside = [w for w in ws if lo <= w["top"] < hi and w["x0"] < x_date - 2]
                    g["label"] = re.sub(r"^曜日", "", "".join(w["text"] for w in sorted([w for w in inside if w["x0"] > x_date - 30], key=lambda w: w["top"])))
                    tw = sorted([w for w in inside if 85 < w["x0"] < x_date - 30 and w["size"] >= 8 and not re.fullmatch(r"[町内会名]", w["text"])], key=lambda w: (w["top"], w["x0"]))
                    lines = []  # 行ごとに語をつなぐ (「(5 )」のように 1 行が語に割れることがある)
                    for w in tw:
                        if lines and abs(lines[-1][0]["top"] - w["top"]) < 3:
                            lines[-1].append(w)
                        else:
                            lines.append([w])
                    g["towns"] = ["".join(w["text"] for w in sorted(ln, key=lambda w: w["x0"])) for ln in lines]
                    g["burnable"] = burn
    return out


# 倉渕: 色 (RGB を小数 3 桁に丸めたもの) → 意味
KURABUCHI_COLORS = {
    (0.945, 0.62, 0.761): "burn_A",   # 桃: 1区・2区・4区・6区 (月・木)
    (0.493, 0.807, 0.956): "burn_B",  # 水色: 3区・5区・7区・8区 (火・金)
    (0.77, 0.565, 0.747): "nb",       # 紫: 不燃ごみ
}


def kurabuchi(path):
    out = []
    with pdfplumber.open(path) as pdf:
        page = pdf.pages[0]
        ws = page.extract_words(x_tolerance=1, extra_attrs=["size"])
        dow = set("月火水木金土日")
        # 日の数字と、その右の曜日の字 (同じ top)
        days = []
        for w in ws:
            if re.fullmatch(r"\d{1,2}", w["text"]) and abs(w["size"] - 8.75) < 0.1:
                d = [v for v in ws if v["text"] in dow and abs(v["top"] - w["top"]) < 1 and 0 < v["x0"] - w["x1"] < 6]
                if len(d) != 1:
                    fail(f"{path}: {w['text']} の曜日が無い")
                days.append({"x": w["x1"], "top": w["top"], "bottom": w["bottom"], "day": int(w["text"]), "dow": d[0]["text"]})
        # 月のブロック: 列 (日の数字の右端 x) × 段 (上 4〜9月 / 下 10〜3月)
        cols = []
        for x in sorted(d["x"] for d in days):
            if not cols or x - cols[-1] > 20:
                cols.append(x)
        if len(cols) != 6:
            fail(f"{path}: 月の列が {len(cols)}")
        tops = sorted(d["top"] for d in days)
        split = next(b for a, b in zip(tops, tops[1:]) if b - a > 40)
        blocks = {}
        for d in days:
            ci = max(i for i, c in enumerate(cols) if d["x"] >= c - 1)
            month = MONTHS[ci + (6 if d["top"] >= split else 0)]
            blocks.setdefault(month, []).append(d)
        for month, ds in blocks.items():
            ds.sort(key=lambda d: d["top"])
            if [d["day"] for d in ds] != list(range(1, len(ds) + 1)):
                fail(f"{path}: {month}月の日が 1 から並ばない")
            x = ds[0]["x"]
            for d in ds:
                mid = (d["top"] + d["bottom"]) / 2
                kinds = set()
                for r in page.rects:
                    if not r.get("fill") or not (r["top"] - 0.5 <= mid <= r["bottom"] + 0.5):
                        continue
                    col = tuple(round(v, 3) for v in (r.get("non_stroking_color") or ()))
                    # 可燃ごみ欄 (日の数字の右端から 44〜78pt)・不燃ごみ欄 (78〜112pt)
                    if col in KURABUCHI_COLORS and x + 40 < r["x0"] < x + 82:
                        kinds.add(KURABUCHI_COLORS[col])
                    # 「資源物収集」の帯: 紺で、し尿汲取〜不燃ごみの欄にまたがる
                    if col == (0.0, 0.409, 0.717) and x < r["x0"] < x + 20 and r["x1"] - r["x0"] > 90:
                        kinds.add("res")
                out.append({"month": month, "day": d["day"], "dow": d["dow"], "kinds": sorted(kinds)})
    return out


if __name__ == "__main__":
    mode, path = sys.argv[1], sys.argv[2]
    print(json.dumps({"groups": groups, "kurabuchi": kurabuchi}[mode](path), ensure_ascii=False))
