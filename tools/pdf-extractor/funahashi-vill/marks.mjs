// calendar.py の出力 (マスごとの色の割合) → 日ごとの札。build と verify が共有する。
//
// 割合は「その色に最も近い画素の割合」。どの値も、札のあるマスと無いマスで大きく離れている
// (令和8年度版の実測。例: 可燃の pink は札あり 0.66〜0.83 / 札なし 0.08 以下)。
// 境目の近く (下の lo と hi の間) に来たら、読み違いか版の変化なので止める。
export const THRESH = {
  pink: [0.15, 0.5], // 可燃
  blue: [0.15, 0.4], // びん・缶
  fune: [0.15, 0.35], // 不燃
  cyan: [0.02, 0.05], // プラの枠
  bottom_black: [0.05, 0.12], // 可燃の札の下の「剪定枝」(黒い字)
  ring_black: [0.1, 0.25], // びん・缶の札の太い黒枠 (紙容器の日)
  lower_gray: [0.2, 0.5], // 不燃の札の下半分の「古紙類」(灰色の札)
};

function on(v, key, where) {
  const [lo, hi] = THRESH[key];
  if (v <= lo) return false;
  if (v >= hi) return true;
  throw new Error(`${where}: ${key}=${v} が境目 (${lo}〜${hi}) にある`);
}

// cells: calendar.py の出力 → Map<iso, Set<mark>>
export function marksByDate(cells) {
  const out = new Map();
  for (const c of cells) {
    const where = c.date ?? `${c.month} の空きマス (行 ${c.row} 列 ${c.col})`;
    const f = c.frac;
    const main = ['pink', 'blue', 'fune', 'cyan'].filter((k) => on(f[k], k, where));
    if (!c.date) {
      if (main.length || f.white < 0.95) throw new Error(`${where} に何かある`);
      continue;
    }
    if (main.length > 1) throw new Error(`${where}: 札が 2 色 (${main})`);
    const m = new Set();
    if (main[0] === 'pink') {
      m.add('kanen');
      if (on(c.bottom_black, 'bottom_black', where)) m.add('sentei');
    } else if (main[0] === 'blue') {
      m.add('bin');
      if (on(c.ring_black, 'ring_black', where)) m.add('kami');
    } else if (main[0] === 'fune') {
      m.add('funen');
      if (on(c.lower_gray, 'lower_gray', where)) m.add('koshi');
    } else if (main[0] === 'cyan') {
      m.add('pura');
    } else if (f.white < 0.8) {
      throw new Error(`${where}: 札が無いのに白が ${f.white}`);
    }
    if (out.has(c.date)) throw new Error(`${c.date} のマスが 2 つ`);
    out.set(c.date, m);
  }
  return out;
}
