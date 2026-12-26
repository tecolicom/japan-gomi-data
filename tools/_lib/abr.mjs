// デジタル庁 アドレス・ベース・レジストリ (ABR) 町字マスターの取得 (公共データ利用規約 第1.0版 = PDL1.0)。
// areas の yomi / machiaza_id はここ由来。詳細は README「areas の読み・町字ID ソース」。
//
// 以前は各 extractor の fetch-yomi.mjs に同じものが 8 コピーされていた (2026-08-10 に集約)。
// 集約したのは「県版フルセット + lg_code 前方一致」の形だけ。次の 4 本は形が違うので
// 各自の実装を残している:
//   okayama   … 県版 (フルセットでない mt_town) を使う
//   kurashiki … 市区町村版 (mt_town_city332020)
//   yokohama / kawasaki … 日本郵便 ken_all を第2の読みソースとして併用する
import { writeFileSync, mkdirSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const ABR_FULLSET_PREF = (pref) =>
  `https://data.address-br.digital.go.jp/mt_town_fullset/pref/mt_town_fullset_pref${pref}.csv.zip`;

export const kata2hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 47 都道府県分の同梱版 (scripts/update-abr.mjs で取り直す)。配信元に届かないときだけ使う。
export const ABR_BUNDLE_DIR = 'data/abr';
const BUNDLE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', ABR_BUNDLE_DIR);

// 同梱版の取得日。無ければ null。
export function abrBundleDate() {
  try { return JSON.parse(readFileSync(join(BUNDLE, 'manifest.json'), 'utf8')).fetched; }
  catch { return null; }
}

// 県版フルセット CSV を cacheDir に用意して、{ csvPath, source } を返す (既にあれば再取得しない)。
// 配信元を先に試し、届かなければ (海外からの接続で 403 など) 同梱版の zip を使う。
// source は 'cache' | 'network' | 'bundle:<取得日>'。cache/abr-source.txt にも残す。
export async function downloadAbr({ pref, cacheDir, force = false }) {
  mkdirSync(cacheDir, { recursive: true });
  const base = `mt_town_fullset_pref${pref}.csv`;
  const csvPath = join(cacheDir, base);
  const srcPath = join(cacheDir, 'abr-source.txt');
  if (existsSync(csvPath) && !force) {
    return { csvPath, source: existsSync(srcPath) ? readFileSync(srcPath, 'utf8').trim() : 'cache' };
  }
  const zipPath = join(cacheDir, `${base}.zip`);
  let source;
  try {
    const res = await fetch(ABR_FULLSET_PREF(pref));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
    source = 'network';
  } catch (e) {
    const bundled = join(BUNDLE, `${base}.zip`);
    if (!existsSync(bundled)) throw new Error(`ABR fetch: ${e.message} (同梱版 ${ABR_BUNDLE_DIR}/${base}.zip も無い)`);
    copyFileSync(bundled, zipPath);
    source = `bundle:${abrBundleDate() ?? 'unknown'}`;
    console.warn(`ABR 配信元に届かない (${e.message})。同梱版 (取得日 ${abrBundleDate() ?? '不明'}) を使う`);
  }
  execFileSync('unzip', ['-o', '-q', zipPath, '-d', cacheDir]);
  writeFileSync(srcPath, source + '\n');
  return { csvPath, source };
}

// CSV → 町字 [{ lg, id, oaza, kana, chome_number }]。
// lgPrefix は団体コードの前方一致。6 桁なら 1 自治体、短くすれば政令市の区をまとめて拾える。
// ABR は同一町字の重複行を持つので machiaza_id で uniq する。status_flg '0' (廃止) は除く。
export function parseAbrCsv(csv, lgPrefix) {
  const lines = csv.trim().split('\n');
  const h = lines[0].split(',');
  const col = (n) => h.indexOf(n);
  const [iLg, iId, iOaza, iKana, iChNum, iStatus] =
    ['lg_code', 'machiaza_id', 'oaza_cho', 'oaza_cho_kana', 'chome_number', 'status_flg'].map(col);
  if (iLg < 0 || iId < 0 || iOaza < 0) throw new Error('ABR CSV: 想定した列 (lg_code/machiaza_id/oaza_cho) が無い');

  const byId = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (!c[iLg]?.startsWith(lgPrefix)) continue;
    if (iStatus >= 0 && c[iStatus] === '0') continue;
    if (!c[iOaza] || byId.has(c[iId])) continue;
    byId.set(c[iId], {
      lg: c[iLg],
      id: c[iId],
      oaza: c[iOaza],
      kana: c[iKana] ? kata2hira(c[iKana]) : null,
      chome_number: c[iChNum] ? Number(c[iChNum]) : null,
    });
  }
  return [...byId.values()];
}

// 取得 → 抽出 → cache/abr-town.json 出力までの定型。fetch-yomi.mjs はこれ 1 呼び出しで済む。
export async function writeAbrTownJson({ pref, lgPrefix, cacheDir, force = false, label }) {
  const { csvPath, source } = await downloadAbr({ pref, cacheDir, force });
  const towns = parseAbrCsv(readFileSync(csvPath, 'utf8'), lgPrefix);
  writeFileSync(join(cacheDir, 'abr-town.json'), JSON.stringify({ towns }, null, 1));
  console.log(`ABR ${label ?? lgPrefix} 町字 ${towns.length} 件 -> cache/abr-town.json (${source})`);
  return towns;
}

// 同梱版の県版フルセットを、列名をキーにした行の配列で返す。取得しに行かないので出力が決定的になる
export function readAbrBundle(pref) {
  const zip = join(BUNDLE, `mt_town_fullset_pref${pref}.csv.zip`);
  const csv = execFileSync('unzip', ['-p', zip], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const [head, ...rows] = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((l) => l.split(','));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
