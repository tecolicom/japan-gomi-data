# 朝日町 各カレンダー上部の凡例 (文字レイヤで読んだもの) を手で書き写した規則。
# B: 燃やせるごみの曜日 / VK: ビニ・プラ (1・3・4・5回目) と金属・粗大 (2回目、祝日なら3回目) の曜日 /
# R: 資源物の金曜の回 / RW: 12〜3月の資源物の金曜の回
WD = {'月': 0, '火': 1, '水': 2, '木': 3, '金': 4, '土': 5, '日': 6}
def r(b, vk, rr, rw): return {'B': [WD[c] for c in b], 'VK': WD[vk], 'R': rr, 'RW': rw}
RULES = {
 '10nanbomatinanbohoka': r('月水金', '木', (1, 3), 1),
 '11nanbonozoku': r('火金', '水', (1, 3), 1),
 '12tonomati': r('火金', '月', (2, 4), 4),
 '13yamazakinozoku': r('火金', '木', (2, 4), 4),
 '14ooienosyou': r('月木', '金', (2, 4), 4),
 '4tomari1ku2ku': r('火木土', '月', (2, 4), 2),
 '5tomari2kunozoku': r('月水金', '木', (2, 4), 2),
 '6tomari2kuhontyousaiwaityou': r('火木土', '水', (2, 4), 2),
 '7tomari3ku': r('火木土', '水', (1, 3), 3),
 '8gokasyousakuramatiasahigaoka': r('月水金', '木', (1, 3), 3),
 '9gokasyoutukiyamakusanoakagawa': r('月水金', '火', (1, 3), 3),
 'daira': r('月金', '火', (1, 3), 1),
 'sakaimiyazaki': r('月水金', '火', (1, 3), 1),
 'sasagawa': r('水土', '火', (1, 3), 1),
}
