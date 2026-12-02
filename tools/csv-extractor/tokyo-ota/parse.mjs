// 大田区の収集曜日表記のパーサ。
//
// 一次ソース XLSX の 1 行 = 町名 × 丁目グループ × (プラ/資源/可燃/不燃/管轄)。
// セル結合は extract.py が埋め済み。曜日セルは改行区切り ("月曜\n木曜")、
// 不燃セルは "第2第4\n金曜" 形式。
//
// 丁目セルは次の形を取る:
//   "全域"                                        → ABR の全丁目へ展開
//   "1丁目・2丁目・4丁目"                          → 丁目ごとに area 化
//   "3丁目・5丁目〔1～22番・25番・26番〕\n6丁目…"  → 〔…〕は直前の丁目群への番地制限。
//     同じ丁目が複数行に割れる場合は判別子を area 名へ昇格させる (playbook §2)。
import { parseWeeklyJa, parseMonthlyNthJa, normJa, zen2han } from '../../_lib/jp.mjs';

// 波ダッシュ類と空白の正規化 (比較用)。原文表示には使わない。
export const normText = (s) => (s || '')
  .replace(/[〜～]/g, '〜')
  .replace(/[\s　]+/g, '')
  .trim();

// 週次セル "水曜" / "月曜\n木曜" → ['WE'] / ['MO','TH']
export function parseWeeklyCell(text) {
  if (!text) throw new Error('weekly セルが空');
  return parseWeeklyJa(String(text).replace(/\n/g, '・'));
}

// 不燃セル。XLSX "第2第4\n金曜" / PDF "2・4 金" / 事務所別 "第2･4木" をすべて受ける。
export function parseFunenCell(text) {
  if (!text) throw new Error('不燃セルが空');
  const t = normText(text).replace(/･/g, '・').replace(/第(\d)第(\d)/, '第$1・$2');
  return parseMonthlyNthJa(t);
}

// 番地制限の括弧をプレースホルダに置き換える。XLSX は 〔…〕、PDF は （…） を使う。
// 〔…〕 の内側にも （6～19号） のような括弧が入るので、〔 を先に処理する。
function extractBrackets(t) {
  const brackets = [];
  let out = '';
  let i = 0;
  while (i < t.length) {
    const open = t[i];
    if (open === '〔' || open === '（') {
      const close = open === '〔' ? '〕' : '）';
      const j = t.indexOf(close, i);
      if (j < 0) throw new Error(`括弧が閉じていない: "${t}"`);
      brackets.push(t.slice(i + 1, j));
      out += `\x01${brackets.length - 1}\x02`;
      i = j + 1;
    } else {
      out += open;
      i++;
    }
  }
  return { text: out, brackets };
}

// 丁目セル → [{ chome: number|null, banchi: string|null }]
// chome null は「全域」(ABR 展開は build 側)。PDF の "全域（1丁目・2丁目）" は
// 丁目列挙として解釈する (全域の内訳が PDF 側に明記されている)。
// "1・4丁目" のような省略形 (・で並んだ数字が末尾の丁目を共有) にも対応する。
export function parseChomeCell(text) {
  if (!text) throw new Error('丁目セルが空');
  // 年末年始一覧は半角括弧・全角数字で書くので先に寄せる
  let t = zen2han(String(text)).replace(/\(/g, '（').replace(/\)/g, '）')
    .replace(/\[/g, '〔').replace(/\]/g, '〕')
    .replace(/[\s　]+/g, '');
  const zeneikiList = t.match(/^全域（([\d・丁目]+)）$/);
  if (zeneikiList) t = zeneikiList[1];
  else if (t === '全域') return [{ chome: null, banchi: null }];

  const { text: masked, brackets } = extractBrackets(t);
  const out = [];
  let pending = []; // 確定した丁目の蓄積
  const flush = (banchi) => {
    for (const chome of pending) out.push({ chome, banchi });
    pending = [];
  };
  // 括弧は「直前の 1 丁目」にだけかかる (実測で確認: 池上「3丁目・5丁目〔…〕」の
  // 3丁目は全域で、番地制限は 5丁目のみ。大森北「1丁目・4丁目・5丁目〔…〕」も同じ)。
  const flushBanchi = (banchi) => {
    if (!pending.length) throw new Error(`丁目 parse 失敗 (括弧の前に丁目が無い): "${text}"`);
    const last = pending.pop();
    flush(null);
    out.push({ chome: last, banchi });
  };
  // 括弧プレースホルダと区切りを保持したままトークン列にする
  // (改行が落ちた結果 "5丁目<括弧>6丁目" のように 1 断片へ混ざるため)
  for (const tok of masked.split(/(\x01\d+\x02|・)/)) {
    if (!tok || tok === '・') continue;
    const ph = tok.match(/^\x01(\d+)\x02$/);
    if (ph) { flushBanchi(brackets[Number(ph[1])]); continue; }
    // 改行が落ちて "6丁目7丁目" のように連結した断片もありうるので、
    // 「N丁目」と裸の数字の繰り返しとして読み、残りが出たら throw する。
    // 裸の数字は次の「N丁目」と組で確定する ("1・4丁目" → 1丁目・4丁目)。
    const pieces = tok.match(/\d+丁目|\d+/g) || [];
    if (pieces.join('') !== tok) {
      throw new Error(`丁目 parse 失敗: "${text}" (断片 "${tok}")`);
    }
    for (const p of pieces) pending.push(Number(p.replace('丁目', '')));
  }
  flush(null);
  if (!out.length || out.some((s) => !Number.isInteger(s.chome))) {
    throw new Error(`丁目 parse 失敗: "${text}"`);
  }
  return out;
}

// 行 → 正典 rules。
// 資源 (週1回) は 7 品目 (新聞/雑誌・雑がみ/紙パック/段ボール/飲食用びん/飲食用かん/
// ペットボトル) の同日回収で、paper/glass_bottle/beverage_can/pet_bottle へ展開する
// (世田谷・台東の先例)。スプレー缶・カセットボンベも区公式が「資源の回収日に別袋で」
// と明記するため spray_can を同日に含める。days 配列は全種別で共有し同日性を明示する。
export function rowToRules(row) {
  const resourceDays = parseWeeklyCell(row.resource);
  const nb = parseFunenCell(row.non_burnable);
  return [
    { category: 'burnable', pattern: 'weekly', days: parseWeeklyCell(row.burnable) },
    { category: 'non_burnable', pattern: 'monthly_nth', occurrences: nb.occurrences, days: nb.days },
    { category: 'paper', pattern: 'weekly', days: resourceDays },
    { category: 'glass_bottle', pattern: 'weekly', days: resourceDays },
    { category: 'beverage_can', pattern: 'weekly', days: resourceDays },
    { category: 'pet_bottle', pattern: 'weekly', days: resourceDays },
    { category: 'spray_can', pattern: 'weekly', days: resourceDays },
    { category: 'plastic', pattern: 'weekly', days: parseWeeklyCell(row.plastic) },
  ];
}

// 番地表記の比較用正規化。"11番～18番"(PDF) と "11～18番"(XLSX) のような
// 繰り返しの有無を吸収する (番・号が範囲や区切りの前に付く場合は落とす)。
export const banchiNorm = (s) => normText(s)
  .replace(/から/g, '〜')
  .replace(/、/g, '・')
  .replace(/番(?=[〜・])/g, '')
  .replace(/号(?=[〜・])/g, '');

// 行の同一性キー (XLSX ↔ PDF 突合用)。丁目は展開した数値列 + 番地で比べる。
// chome null (全域) は ABR 展開後の丁目列に直してから比べる (build 側で寄せる)。
export function rowKey(row) {
  const segs = parseChomeCell(row.chome)
    .map((s) => `${s.chome ?? '全'}:${s.banchi ? banchiNorm(s.banchi) : ''}`)
    .join('|');
  return `${row.town}|${segs}`;
}

// 行 → areas の展開。abrByTown: Map<町名, [{chome_number, kana, id}]> (ABR 由来)。
// 「全域」は ABR の全丁目へ展開する。番地制限のある丁目は判別子を名へ昇格させる
// (同じ丁目が複数行に割れるため。playbook §2「割れ町」)。
export function expandRowAreas(row, abrByTown) {
  const entries = abrByTown.get(row.town);
  if (!entries) throw new Error(`ABR に無い町名: ${row.town}`);
  const byChome = new Map(entries.map((e) => [e.chome_number, e]));
  const out = [];
  for (const seg of parseChomeCell(row.chome)) {
    if (seg.chome === null) {
      for (const e of [...entries].sort((a, b) => (a.chome_number ?? 0) - (b.chome_number ?? 0))) {
        out.push(e.chome_number === null
          ? { name: row.town, yomi: e.kana, machiaza_id: `${e.lg}-${e.id}`, town: row.town, chome: null, banchi: null }
          : { name: `${row.town}${e.chome_number}丁目`, yomi: `${e.kana}${e.chome_number}`, machiaza_id: `${e.lg}-${e.id}`, town: row.town, chome: e.chome_number, banchi: null });
      }
    } else {
      const e = byChome.get(seg.chome);
      if (!e) throw new Error(`ABR に無い丁目: ${row.town}${seg.chome}丁目`);
      const banchi = seg.banchi ? seg.banchi.replace(/[\s　]+/g, '') : null;
      out.push({
        name: banchi ? `${row.town}${seg.chome}丁目（${banchi}）` : `${row.town}${seg.chome}丁目`,
        yomi: `${e.kana}${seg.chome}`,
        machiaza_id: `${e.lg}-${e.id}`,
        town: row.town,
        chome: seg.chome,
        banchi,
      });
    }
  }
  return out;
}

// area の同一性キー (町名・丁目・番地の正規化形)。生成 YAML の area 名からも
// 復元できる (年末年始一覧は番地を「1から22番」と書くなど表記が揺れるため)。
export const areaKeyOf = ({ town, chome, banchi }) =>
  `${town}|${chome ?? ''}|${banchi ? banchiNorm(banchi) : ''}`;

export function areaKeyFromName(name) {
  const m = name.match(/^(.+?)(\d+)丁目(?:（(.+)）)?$/);
  if (m) return areaKeyOf({ town: m[1], chome: Number(m[2]), banchi: m[3] ?? null });
  return areaKeyOf({ town: name, chome: null, banchi: null });
}

// 日程シグネチャ比較用の正規化済み行表現 (XLSX / PDF / 事務所別 PDF で共通)
export function scheduleOf(row) {
  const nb = parseFunenCell(row.non_burnable);
  return {
    plastic: parseWeeklyCell(row.plastic).join(','),
    resource: parseWeeklyCell(row.resource).join(','),
    burnable: parseWeeklyCell(row.burnable).join(','),
    non_burnable: `${nb.occurrences.join(',')}:${nb.days.join(',')}`,
  };
}

export { normJa };
