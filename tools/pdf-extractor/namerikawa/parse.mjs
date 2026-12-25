// 滑川市 PDF の読み取り (build が使う)。verify は見出しの規則を自前の正規表現で読み直す。
const JA_DAY = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
export const zen2han = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// 見出しの収集区分表 (テキスト層) → { burnable: rule, non_burnable: rule, resource1: rule, resource2: rule }
// 行の並びは 可燃 (毎週)、不燃・資源1・資源2 (毎月 第n)。区分名の一部が文字になっていない地区もある
// (東加積・中加積は「燃やせるごみ（可燃ごみ）」が無い) ので、収集曜日の書き方と並び順で読む。
export function parseHeader(text) {
  const lines = text.split('\n');
  const weekly = lines.filter((l) => l.includes('毎週'));
  const monthly = lines.filter((l) => l.includes('毎月'));
  if (weekly.length !== 1) throw new Error(`見出し: 「毎週」の行が ${weekly.length} 本`);
  if (monthly.length !== 3) throw new Error(`見出し: 「毎月」の行が ${monthly.length} 本`);
  const w = /毎週\s*([日月火水木金土])\s*・\s*([日月火水木金土])(?:\s|$)/.exec(weekly[0]);
  if (!w) throw new Error(`見出し: 可燃の曜日が読めない "${weekly[0]}"`);
  if (!weekly[0].includes('可燃')) throw new Error(`見出し: 「毎週」の行に「可燃」が無い "${weekly[0]}"`);
  const marks = [/不燃/, /資源\s*1|包装\s*1/, /資源2/];
  const kinds = ['non_burnable', 'resource1', 'resource2'];
  const out = { burnable: { pattern: 'weekly', days: [JA_DAY[w[1]], JA_DAY[w[2]]] } };
  monthly.forEach((l, i) => {
    if (!marks[i].test(l)) throw new Error(`見出し: ${i + 1} 本目の「毎月」の行が ${kinds[i]} に見えない "${l}"`);
    const m = /毎月\s*第\s*([0-9０-９])\s*(?:・\s*([0-9０-９])\s*)?([日月火水木金土])(?:\s|$)/.exec(l);
    if (!m) throw new Error(`見出し: ${kinds[i]} の「第n 曜日」が読めない "${l}"`);
    out[kinds[i]] = {
      pattern: 'monthly_nth',
      days: [JA_DAY[m[3]]],
      occurrences: [m[1], m[2]].filter(Boolean).map((x) => Number(zen2han(x))),
    };
  });
  return out;
}

// 注記「※ 5月4日の資源1、5日の可燃ごみは休みます。」→ [{ date, kind, text }]
const NOTE_KIND = { 可燃ごみ: 'burnable', 資源1: 'resource1', 資源ごみ1: 'resource1' };
export function parseNote(text, month, fiscalYear) {
  const m = /^※\s*(.+)は休みます。$/.exec(text);
  if (!m) throw new Error(`注記の形が想定外 "${text}"`);
  const out = [];
  let mo = null;
  for (const part of m[1].split('、')) {
    const p = /^(?:(\d{1,2})月)?(\d{1,2})日の(可燃ごみ|資源ごみ1|資源1)$/.exec(part.trim());
    if (!p) throw new Error(`注記の一部が読めない "${part}" (${text})`);
    if (p[1]) mo = Number(p[1]);
    if (mo === null) throw new Error(`注記に月が無い "${text}"`);
    if (mo !== month) throw new Error(`注記の月 ${mo} が、注記の付いた月 ${month} と違う "${text}"`);
    const y = mo >= 4 ? fiscalYear : fiscalYear + 1;
    out.push({ date: `${y}-${String(mo).padStart(2, '0')}-${String(Number(p[2])).padStart(2, '0')}`, kind: NOTE_KIND[p[3]], text });
  }
  return out;
}

// 暦の画像の読み取り (calendar.py の 1 地区分) → Map<iso, { kinds: [...], off: bool }>
// 月の並びは 4〜3 月、列は日〜土。5 行しかない月で 6 週ある場合、最後の行の左のマスは 2 日分
// (「23/30」のように 2 つの日付が入る)。そのマスに札があれば、どちらの日か決められないので止める。
export function imageEvents(months, fiscalYear) {
  if (months.length !== 12) throw new Error(`暦の月が ${months.length} 個`);
  const out = new Map();
  months.forEach((m, i) => {
    const mo = ((i + 3) % 12) + 1, y = mo >= 4 ? fiscalYear : fiscalYear + 1;
    const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
    const ndays = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const weeks = Math.ceil((first + ndays) / 7);
    if (m.rows !== weeks && !(m.rows === 5 && weeks === 6)) throw new Error(`${mo}月: 行数 ${m.rows} が暦の週数 ${weeks} と合わない`);
    for (const c of m.cells) {
      const days = [];
      const ws = c.row === m.rows - 1 ? Array.from({ length: weeks - c.row }, (_, k) => c.row + k) : [c.row];
      for (const w of ws) {
        const d = w * 7 + c.col - first + 1;
        if (d >= 1 && d <= ndays) days.push(d);
      }
      if (days.length === 2 && c.row !== m.rows - 1) throw new Error(`${mo}月: 2 日分のマスが最後の行に無い`);
      // 日の数字があるのは、その月の日が入るマスだけ (月・年の取り違えを捕まえる)
      if (c.digits !== (days.length > 0)) throw new Error(`${mo}月 行${c.row} 列${c.col}: 数字の有無 (${c.digits}) が暦 (${days.join('/') || 'なし'}) と合わない`);
      if (c.red === 'mid' && !(days.length === 2 && c.col === 0)) {
        throw new Error(`${mo}月 行${c.row} 列${c.col}: 赤い画素が中途半端 (日曜の 2 日分のマス以外)`);
      }
      const off = c.red === 'text';
      if (off && c.boxes.length) throw new Error(`${mo}月 ${days.join('/')}日: 「収集しません」と札が同じマスにある`);
      if (!days.length) {
        if (c.boxes.length || off) throw new Error(`${mo}月 行${c.row} 列${c.col}: 日の無いマスに札か印がある`);
        continue;
      }
      if (days.length === 2) {
        if (c.boxes.length || off) throw new Error(`${mo}月 ${days.join('/')}日: 2 日分のマスに札か印がある (どちらの日か決められない)`);
        continue;
      }
      if (c.boxes.length > 1) throw new Error(`${mo}月${days[0]}日: 札が ${c.boxes.length} 枚 (同じ日に 2 区分は想定していない)`);
      if (!c.boxes.length && !off) continue;
      const iso = `${y}-${String(mo).padStart(2, '0')}-${String(days[0]).padStart(2, '0')}`;
      out.set(iso, { kinds: c.boxes, off });
    }
  });
  return out;
}

// 町内会の一覧 (縦書きを右の列から読んだもの) → 名前の配列。
// 「常盤町１区・２区・３区・４区」のような書き方は 1 つずつに分け、数字は半角にする (対応表 8230 と同じ形)
export function splitTowns(s) {
  const out = [];
  for (const raw of s.split('、')) {
    const t = raw.trim();
    if (!t) throw new Error(`町内会の一覧に空の項目 "${s}"`);
    const m = /^(.+?)([０-９0-9])区((?:・[０-９0-9]区)+)$/.exec(t);
    if (m) {
      const nums = [m[2], ...m[3].split('・').filter(Boolean).map((x) => x.replace('区', ''))];
      for (const n of nums) {
        if (!/^[０-９0-9]$/.test(n)) throw new Error(`町内会の区の番号が読めない "${t}"`);
        out.push(`${m[1]}${zen2han(n)}区`);
      }
    } else {
      out.push(zen2han(t));
    }
  }
  return out;
}
