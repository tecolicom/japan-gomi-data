// course YAML → 全日イベントの静的 .ics を生成する。
// 展開ロジック (categoriesOn) は tools/_lib/schedule.mjs の正典実装を使う
// (city.tecoli の src/lib/gomi-schedule.ts categoriesOn() と等価)。
import { cpSync, readFileSync, readdirSync, writeFileSync, mkdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, PERIOD_RE, parsePeriod, iso, pad2 as pad } from '../tools/_lib/schedule.mjs';
import { courseNo } from './course-no.mjs';
import { patternText } from '../assets/year-columns.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const loadYaml = (p) => yamlParse(readFileSync(p, 'utf8'), {
  customTags: [{ tag: '!!timestamp', test: /.*/, resolve: (s) => s }],
});
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const courseSlug = (c) => c.toLowerCase().replace('-', '');
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const vocab = loadYaml(join(ROOT, 'schema/categories.yaml')).categories;

const labelOf = (cat, taxOv) => taxOv?.[cat]?.label ?? vocab[cat]?.label ?? cat;

// 資料から収集日を決められない区分のあるコース (metadata.undetermined) を、町のページで「コース不明」に
// まとめるための中身。known: 分かっている区分の曜日と、休みになる日。missing: 決められない区分。unknown: 収集があるか分からない日
function undeterminedInfo(m, rules, overrides, unknown, { taxOv, taxGroups }) {
  const daysOf = (ov, c) => [...expandRange(m.period, rules, ov, unknown)].filter(([, cats]) => cats.includes(c)).map(([d]) => d);
  const cats = [...new Set(rules.map((r) => r.category))];
  const plain = Object.fromEntries(cats.map((c) => [c, daysOf([], c)]));
  const known = [];
  for (const c of cats) {
    const days = plain[c], when = patternText(days, m.period, unknown.map((u) => ({ from: iso(u.from), to: iso(u.to) }))).when;
    if (!when) throw new Error(`${m.city}/${m.course}: ${c} の曜日を文にできない`);
    // 同じ日に集める区分の括り名があり、全部の品目がそろっていれば、1 つにまとめる
    const g = taxGroups.find((x) => x.members.includes(c) && x.members.every((k) => plain[k]?.join() === days.join()));
    const label = g ? g.label.replace(/[（(].*$/, '') : labelOf(c, taxOv);
    if (known.some((k) => k.label === label)) continue;
    const actual = new Set(daysOf(overrides, c));
    known.push({ label, when, closed: days.filter((d) => !actual.has(d)) });
  }
  return { known, missing: m.undetermined.map((c) => labelOf(c, taxOv)), unknown: unknown.map((u) => [iso(u.from), iso(u.to)]) };
}

// (handle, slug) ごとに全年度の VEVENT を集約
const muniDir = join(ROOT, 'municipalities');
const OUT = join(ROOT, 'ics');
if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
// cal/<handle>/<slug>/index.html — コースごとの収集カレンダーのページ (パスがパーマリンク)。
// 描画は assets/calendar.{css,js} に共通化し、ここでは薄い HTML だけを書く
// (全国 5 万コース規模でも 1 ページ約 2 KB に収める)。
const CAL_OUT = join(ROOT, 'cal');
if (existsSync(CAL_OUT)) rmSync(CAL_OUT, { recursive: true, force: true });
// ページが読む部品の置き場 cal/assets/<版>/。GitHub Pages のファイルは 1 つずつ別々に 10 分ほどブラウザや配信側に残るので、
// 同じアドレスのままだと、公開の直後に新しいページと古い部品が混ざる。assets/ の中身から作った版の印を置き場の名前にし、
// 中身が変わったら全部がそろって新しいアドレスになるようにする。部品どうしは相対パスで読むので、必ず同じ置き場にそろう。
// 公開すると前の版の置き場は消える。ブラウザや配信側に残った前のページがそれを読みに行ったときは、ページの onerror と
// calendar.js の part() が、いつも最新がある assets/ から読み直す。
// (?v= を付ける形は、配信側が ? から後ろを区別せず、古い中身を返すことがあるので使わない)
const V = readdirSync(join(ROOT, 'assets'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => join(f.parentPath ?? f.path, f.name)).sort()
  .reduce((h, p) => h.update(`${relative(ROOT, p)}\0`).update(readFileSync(p)), createHash('sha256')).digest('hex').slice(0, 10);
cpSync(join(ROOT, 'assets'), join(CAL_OUT, 'assets', V), { recursive: true });
const template = (name) => readFileSync(join(ROOT, 'scripts', name), 'utf8').replaceAll('{{ASSETS}}', `cal/assets/${V}`);
const CAL_TEMPLATE = template('calendar-page.html');
// cal/<handle>/index.html — 自治体のページ。町名からコースを探せる。描画は assets/city.js、
// データは ics/<handle>/courses.json (コースと町名・読み)
const CITY_TEMPLATE = template('city-page.html');
// 町全体に当てはまる利用者向けの備考 (meta.yaml の notices)。無い町のページは変わらない
const noticesHtml = (ns) => (ns ?? []).map((n) => (typeof n === 'string' ? { text: n } : n)).map((n) =>
  `\n  <p class="notice">※ ${htmlEsc(n.text)}${n.source_url
    ? ` <a href="${htmlEsc(n.source_url)}" target="_blank" rel="noopener">公式の案内</a>` : ''}</p>`).join('');
const htmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// municipalities/<県>/<handle>/ の2階層。handle は leaf 名。ics/ 出力は handle フラット。
const isDir = (p) => statSync(p).isDirectory();
const handles = [];
for (const pref of readdirSync(muniDir).filter((p) => isDir(join(muniDir, p)))) {
  const prefDir = join(muniDir, pref);
  for (const h of readdirSync(prefDir).filter((h) => isDir(join(prefDir, h)))) {
    handles.push({ handle: h, dir: join(prefDir, h), pref });
  }
}
let count = 0;
const indexRows = []; // 自治体コードから探せる一覧 (ics/index.csv)
const SITE = 'https://tecolicom.github.io/japan-gomi-data';
const ICS_BASE = `${SITE}/ics`;
for (const { handle, dir, pref } of handles) {
  // survey.yaml のみの「調査済み・未収録」ディレクトリは配信対象外
  if (!existsSync(join(dir, 'meta.yaml'))) continue;
  const meta = loadYaml(join(dir, 'meta.yaml'));
  // 調べた経緯や分からなかったことを読める場所。README.md が無い町もあるので、町のフォルダを開く (README.md があれば一覧の下に出る)
  const folder = `https://github.com/tecolicom/japan-gomi-data/tree/main/municipalities/${pref}/${handle}`;
  const { overrides: taxOv = {}, groups: taxGroups = [] } = loadYaml(join(dir, 'taxonomy.yaml'));
  // slug -> { courseLabel, dtstamp, events: [{day,next,title}] }
  const bySlug = new Map();

  // **期間ディレクトリは昇順に並べてから回す。** 1 自治体が複数の収録期間を持つことがある
  // (現行版が切れる前に次版が出る自治体。西東京が最初の例)。readdirSync の順序は
  // 保証されないので、明示的に並べて「最新の期間が最後」にする。
  const periods = readdirSync(dir).filter((e) => PERIOD_RE.test(e)).sort();

  // **期間が重なっていないことを確かめる。** イベントは全期間ぶんを単純に積むので、
  // 重なっていると同じ日が 2 度入り、しかも中身が違えば矛盾したまま配信される。
  // 重なりは収録の誤りなので配信前に落とす。
  for (let i = 1; i < periods.length; i++) {
    const a = parsePeriod(periods[i - 1]), b = parsePeriod(periods[i]);
    if (a.to >= b.from) {
      throw new Error(`${handle}: 収録期間が重なっている ${periods[i - 1]} と ${periods[i]}`);
    }
  }

  for (const entry of periods) {
    for (const f of readdirSync(join(dir, entry))) {
      if (!/^course-.*\.yaml$/.test(f)) continue;
      const { metadata: m, rules, overrides = [], unknown_periods: unknown = [] } = loadYaml(join(dir, entry, f));
      const slug = courseSlug(m.course);
      // 展開範囲は収録期間そのもの。ディレクトリ名と metadata.period の食い違いは配信前に落とす。
      if (m.period !== entry) throw new Error(`${handle}/${entry}/${f}: metadata.period "${m.period}" がディレクトリ名と不一致`);
      // **イベントは全期間ぶんを積み、それ以外のメタ情報は最新の期間で上書きする。**
      // 期間を昇順に回しているので後の代入が勝つ。以前は最初に読んだ期間が勝っていて、
      // 2 期間を持つ自治体では**失効した版の period / yaml_path / source_url を配っていた**
      // (西東京で 10/1 以降に「出典」を辿ると令和7年度版のページに飛んだ)。
      // areas も最新を採る — 「今どの町がこのコースか」を表す値なので、
      // 版をまたいで足し合わせると、コースから外れた町を含んだままになる。
      const rec = bySlug.get(slug) || { events: [], closed: [], periods: [] };
      rec.periods.push(m.period);
      Object.assign(rec, {
        courseLabel: `${m.course} ${m.course_name_ja ?? ''}`.trim(),
        dtstamp: `${iso(m.source.extracted_at).replace(/-/g, '')}T000000Z`,
        course: m.course, courseNameJa: m.course_name_ja ?? '',
        // 収録期間と出典 YAML のパス。期間は自治体ごとに違うので画面に出す
        // (course 値は course-<値>.yaml のファイル名とそのまま一致する)
        period: m.period, yamlPath: `municipalities/${pref}/${handle}/${entry}/${f}`,
        areas: (m.areas || []).map((a) => a.name),
        // 自治体ページの町名検索用 (読みでも引けるようにする)。4 つ目は注記の理由で、あるときだけ入れる
        areaDetail: (m.areas || []).map((a) => [a.name, a.yomi ?? '', a.note ?? '', ...(a.note_detail ? [a.note_detail] : [])]),
        undetermined: m.undetermined ? undeterminedInfo(m, rules, overrides, unknown, { taxOv, taxGroups }) : null,
        // 照合用の一次ソース URL (コース別 PDF を優先。無ければ自治体の掲載ページ)
        sourceUrl: m.source?.pdf_url || m.source?.source_url || meta.source?.schedule_url || '',
      });
      for (const [key, cats] of expandRange(m.period, rules, overrides, unknown)) {
        const d = new Date(key + 'T00:00:00');
        rec.events.push({
          day: ymd(d),
          next: ymd(new Date(d.getTime() + 86400000)),
          title: '🗑 ' + cats.map((c) => labelOf(c, taxOv)).join('、'),
          cats,
        });
      }
      // 休みと書かれている日 (年末年始など)。days に無いだけの日と違い、一次ソースが「休」と告げている日
      rec.closed.push(...overrides.filter((o) => o.cancelled && /休/.test(o.note ?? '')).map((o) => iso(o.date)));
      // 不明区間は収集日を出さない代わりに、確認を促す案内を 1 件置く。
      // 黙って消すと「収集なし」に見えるため (収集ありの断定と同じ誤り)。
      for (const u of unknown) {
        const from = new Date(iso(u.from) + 'T00:00:00'), to = new Date(iso(u.to) + 'T00:00:00');
        rec.events.push({
          day: ymd(from),
          next: ymd(new Date(to.getTime() + 86400000)),
          lastDay: ymd(to),
          title: '⚠️ 収集日は自治体の告知をご確認ください',
          cats: [],
          unknown: true,
          note: u.reason,
        });
      }
      bySlug.set(slug, rec);
    }
  }
  const cityCourses = [], cityUndetermined = [];
  const names = [...bySlug.values()].map((r) => r.courseNameJa);
  for (const [slug, rec] of bySlug) {
    if (slug === 'courses') throw new Error(`${handle}: course "courses" は ics/<handle>/courses.json と衝突する`);
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tecoli//gomi//JP', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    L.push(`X-WR-CALNAME:${esc('ゴミ収集 ' + rec.courseLabel)}`);
    L.push('X-WR-TIMEZONE:Asia/Tokyo');
    for (const ev of rec.events) {
      L.push('BEGIN:VEVENT');
      L.push(`UID:gomi-${handle}-${rec.course}-${ev.day}@city.tecoli.com`);
      L.push(`DTSTAMP:${rec.dtstamp}`);
      L.push(`DTSTART;VALUE=DATE:${ev.day}`);
      L.push(`DTEND;VALUE=DATE:${ev.next}`);
      L.push(`SUMMARY:${esc(ev.title)}`);
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    const outDir = join(OUT, handle);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, `${slug}.ics`), L.join('\r\n') + '\r\n');
    // 同名 .json — カレンダービュー (calendar.html) 用。日付→種別キーと自治体別ラベル・色
    const usedCats = [...new Set(rec.events.flatMap((ev) => ev.cats))];
    // 自治体が同日一括の収集に付けた括り名のうち、このコースで全品目が同じ日に揃うもの (判定の決まりは taxonomy.schema.json)
    const dayKey = (c) => rec.events.filter((ev) => ev.cats.includes(c)).map((ev) => ev.day).join();
    const groups = taxGroups.filter((g) => usedCats.includes(g.members[0]) && g.members.every((c) => dayKey(c) === dayKey(g.members[0])))
      .map(({ label, short, members }) => ({ label, short, members }));
    const isoDay = (y) => `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6, 8)}`;
    writeFileSync(join(outDir, `${slug}.json`), JSON.stringify({
      city: meta.name_ja, pref, handle,
      course: rec.course, course_name_ja: rec.courseNameJa, areas: rec.areas,
      period: rec.period, yaml_path: rec.yamlPath,
      // 次の版を並べて収録している間は、今の版の月もページで見られるように全部の期間を渡す
      ...(rec.periods.length > 1 ? { periods: rec.periods } : {}),
      source_url: rec.sourceUrl,
      labels: Object.fromEntries(usedCats.map((c) => [c, {
        label: taxOv?.[c]?.label ?? vocab[c]?.label ?? c,
        short: taxOv?.[c]?.short ?? vocab[c]?.short ?? c,
        color: vocab[c]?.color ?? '#888',
      }])),
      // days は「収集がある日」だけ。不明区間の案内は混ぜず unknown に分けて出す
      // (days に空配列で入れると「収集なしが確定した日」と区別できなくなる)
      days: Object.fromEntries(rec.events.filter((ev) => ev.cats.length).map((ev) => [isoDay(ev.day), ev.cats])),
      ...(groups.length ? { groups } : {}),
      ...(rec.closed.length ? { closed: rec.closed } : {}),
      ...(rec.events.some((ev) => ev.unknown) ? {
        unknown: rec.events.filter((ev) => ev.unknown).map((ev) => ({
          from: isoDay(ev.day), to: isoDay(ev.lastDay), reason: ev.note,
        })),
      } : {}),
    }) + '\n');
    if (!/^[a-z0-9-]+$/.test(handle) || !/^[a-z0-9-]+$/.test(slug)) {
      throw new Error(`パスに使えない handle / course: ${handle}/${slug}`);
    }
    // 見出しは番号を小さく前に置く。ページの題は小さい字が使えないので、名前だけにする (同名のコースがあるときは番号も)
    const no = courseNo(rec.course, rec.courseNameJa, names);
    const name = rec.courseNameJa || `コース ${rec.course}`;
    const same = names.filter((n) => n && n === rec.courseNameJa).length > 1;
    const calTitle = `${meta.name_ja} ${same ? `${no} ` : ''}${name}`;
    const heading = `${htmlEsc(meta.name_ja)} ${no ? `<small>${htmlEsc(no)}</small> ` : ''}${htmlEsc(name)}`;
    const calDesc = rec.areas.length
      ? `対象地区: ${rec.areas.slice(0, 8).join('、')}${rec.areas.length > 8 ? ` ほか (${rec.areas.length} 区域)` : ''}`
      : `${meta.name_ja} のごみ収集カレンダー`;
    const calDir = join(CAL_OUT, handle, slug);
    mkdirSync(calDir, { recursive: true });
    writeFileSync(join(calDir, 'index.html'), CAL_TEMPLATE
      .replaceAll('{{COURSE}}', () => `${handle}/${slug}`)
      .replaceAll('{{ROOT}}', () => '../../../')
      .replaceAll('{{SITE}}', () => SITE)
      .replaceAll('{{HANDLE}}', () => handle)
      .replaceAll('{{CITY}}', () => htmlEsc(meta.name_ja))
      .replaceAll('{{FOLDER}}', () => folder)
      .replaceAll('{{URL}}', () => `${SITE}/cal/${handle}/${slug}/`)
      .replaceAll('{{TITLE}}', () => htmlEsc(calTitle))
      .replaceAll('{{HEADING}}', () => heading)
      .replaceAll('{{DESC}}', () => htmlEsc(calDesc)));
    // 収集日を決められない区分のあるコースは、コースの一覧に入れない。上の .ics とページは、使っている人のために作り続ける
    if (rec.undetermined) {
      cityUndetermined.push({ course: rec.course, slug, no, name: rec.courseNameJa, areas: rec.areaDetail, ...rec.undetermined });
      count++;
      continue;
    }
    indexRows.push({
      code: meta.code, pref, handle, name_ja: meta.name_ja,
      course: rec.course, course_name_ja: rec.courseNameJa,
      areas: rec.areas.join('；'),
      ics: `${ICS_BASE}/${handle}/${slug}.ics`,
    });
    cityCourses.push({ course: rec.course, slug, no, name: rec.courseNameJa, areas: rec.areaDetail });
    count++;
  }
  if (!cityCourses.length) continue;
  for (const cs of [cityCourses, cityUndetermined]) cs.sort((a, b) => a.course.localeCompare(b.course, 'ja', { numeric: true }));
  writeFileSync(join(OUT, handle, 'courses.json'), JSON.stringify({
    city: meta.name_ja, pref, handle, code: meta.code,
    official_url: meta.source?.index_url || '',
    courses: cityCourses,
    ...(cityUndetermined.length ? { undetermined: cityUndetermined } : {}),
  }) + '\n');
  // 町名で探す欄は、コース名と別に町名が収録されているときだけ出す
  // (鶴ヶ島のように areas がコース名と同じ「A地区」だけの自治体では探しようがない)
  const searchable = cityCourses.some((c) => c.areas.some(([n]) => n !== c.name));
  const cityDesc = `${meta.name_ja}のごみ収集日。町名から収集コースを探して、カレンダーで見る・購読する (${cityCourses.length} コース)`;
  mkdirSync(join(CAL_OUT, handle), { recursive: true });
  writeFileSync(join(CAL_OUT, handle, 'index.html'), CITY_TEMPLATE
    .replaceAll('{{HANDLE}}', () => handle)
    .replaceAll('{{ROOT}}', () => '../../')
    .replaceAll('{{SITE}}', () => SITE)
    .replaceAll('{{URL}}', () => `${SITE}/cal/${handle}/`)
    .replaceAll('{{CITY}}', () => htmlEsc(meta.name_ja))
    .replaceAll('{{FOLDER}}', () => folder)
    .replaceAll('{{NCOURSES}}', () => String(cityCourses.length))
    .replaceAll('{{NOTICES}}', () => noticesHtml(meta.notices))
    .replaceAll('{{SEARCHABLE}}', () => (searchable ? '' : ' hidden'))
    .replaceAll('{{DESC}}', () => htmlEsc(cityDesc)));
}
// ics/index.csv — 自治体コード・handle・町名からコースと ICS URL を引ける一覧
const csvEsc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const cols = ['code', 'pref', 'handle', 'name_ja', 'course', 'course_name_ja', 'areas', 'ics'];
indexRows.sort((a, b) => a.code.localeCompare(b.code) || a.course.localeCompare(b.course, 'ja', { numeric: true }));
writeFileSync(join(OUT, 'index.csv'),
  '﻿' + [cols.join(','), ...indexRows.map((r) => cols.map((c) => csvEsc(r[c] ?? '')).join(','))].join('\n') + '\n');
console.log(`generated ${count} .ics files under ics/ (+index.csv ${indexRows.length} rows)`);
