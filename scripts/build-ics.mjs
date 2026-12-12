// course YAML → 全日イベントの静的 .ics を生成する。
// 展開ロジック (categoriesOn) は tools/_lib/schedule.mjs の正典実装を使う
// (city.tecoli の src/lib/gomi-schedule.ts categoriesOn() と等価)。
import { readFileSync, readdirSync, writeFileSync, mkdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandDetail, PERIOD_RE, parsePeriod, iso, pad2 as pad } from '../tools/_lib/schedule.mjs';
import { fold, normNotices, noticesFor, description } from './ics-notes.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const loadYaml = (p) => yamlParse(readFileSync(p, 'utf8'), {
  customTags: [{ tag: '!!timestamp', test: /.*/, resolve: (s) => s }],
});
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const courseSlug = (c) => c.toLowerCase().replace('-', '');
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const vocab = loadYaml(join(ROOT, 'schema/categories.yaml')).categories;

const labelOf = (cat, taxOv) => taxOv?.[cat]?.label ?? vocab[cat]?.label ?? cat;

// (handle, slug) ごとに全年度の VEVENT を集約
// 入出力先はテスト (scripts/build-ics.test.mjs) が一時ディレクトリへ差し替える
const muniDir = process.env.GOMI_MUNI_DIR || join(ROOT, 'municipalities');
const OUT_BASE = process.env.GOMI_OUT_DIR || ROOT;
const OUT = join(OUT_BASE, 'ics');
if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
// cal/<handle>/<slug>/index.html — コースごとの収集カレンダーのページ (パスがパーマリンク)。
// 描画は assets/calendar.{css,js} に共通化し、ここでは薄い HTML だけを書く
// (全国 5 万コース規模でも 1 ページ約 2 KB に収める)。
const CAL_OUT = join(OUT_BASE, 'cal');
if (existsSync(CAL_OUT)) rmSync(CAL_OUT, { recursive: true, force: true });
const CAL_TEMPLATE = readFileSync(join(ROOT, 'scripts/calendar-page.html'), 'utf8');
// cal/<handle>/index.html — 自治体のページ。町名からコースを探せる。描画は assets/city.js、
// データは ics/<handle>/courses.json (コースと町名・読み)
const CITY_TEMPLATE = readFileSync(join(ROOT, 'scripts/city-page.html'), 'utf8');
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
  const taxOv = (loadYaml(join(dir, 'taxonomy.yaml')).overrides) || {};
  const cityNotices = normNotices(meta.notices);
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
      const rec = bySlug.get(slug) || { events: [] };
      Object.assign(rec, {
        courseLabel: `${m.course} ${m.course_name_ja ?? ''}`.trim(),
        dtstamp: `${iso(m.source.extracted_at).replace(/-/g, '')}T000000Z`,
        course: m.course, courseNameJa: m.course_name_ja ?? '',
        // 収録期間と出典 YAML のパス。期間は自治体ごとに違うので画面に出す
        // (course 値は course-<値>.yaml のファイル名とそのまま一致する)
        period: m.period, yamlPath: `municipalities/${pref}/${handle}/${entry}/${f}`,
        areas: (m.areas || []).map((a) => a.name),
        // 自治体ページの町名検索用 (読みでも引けるようにする)
        areaDetail: (m.areas || []).map((a) => [a.name, a.yomi ?? '', a.note ?? '']),
        // 照合用の一次ソース URL (コース別 PDF を優先。無ければ自治体の掲載ページ)
        sourceUrl: m.source?.pdf_url || m.source?.source_url || meta.source?.schedule_url || '',
      });
      // 備考: コース → 町全体の順。地区の注記は「どの町についての話か」を添えて全予定に出す
      // (購読者は自分の町がどれかを知っている。所属コース不明などの注記を見落とさせない)
      const notices = [...normNotices(m.notices), ...cityNotices];
      const areaNotes = (m.areas || []).filter((a) => a.note).map((a) => `${a.name}: ${a.note}`);
      rec.notices = notices;
      for (const [key, dt] of expandDetail(m.period, rules, overrides, unknown)) {
        const d = new Date(key + 'T00:00:00');
        const day = ymd(d), next = ymd(new Date(d.getTime() + 86400000));
        // ステーション収集の予定。拠点収集が無い日は categories をそのまま使う
        // (従来の SUMMARY と 1 文字も変えないため。categories は重複を含みうる)
        const stationCats = dt.sites.length ? dt.station : dt.categories;
        if (stationCats.length) {
          rec.events.push({
            day, next, cats: dt.categories,
            title: '🗑 ' + stationCats.map((c) => labelOf(c, taxOv)).join('、'),
            desc: description({ dayNotes: dt.notes, notices: noticesFor(notices, stationCats), areaNotes }),
            dayNotes: dt.notes,
          });
        }
        // 拠点収集は場所ごとに別の予定にする。ステーションに出してよい日と取り違えないよう、
        // SUMMARY の記号 (📍) と場所名で区別し、LOCATION に場所を入れる
        const bySite = new Map();
        for (const e of dt.sites) {
          if (!bySite.has(e.site.name)) bySite.set(e.site.name, { site: e.site, cats: [], notes: [] });
          const g = bySite.get(e.site.name);
          g.cats.push(e.category);
          for (const n of e.notes) if (!g.notes.includes(n)) g.notes.push(n);
        }
        let n = 0;
        for (const { site, cats, notes } of bySite.values()) {
          n++;
          rec.events.push({
            day, next, uidSuffix: `-site${n}`,
            cats: stationCats.length || n > 1 ? [] : dt.categories, // days (JSON) には 1 日 1 度だけ載せる
            siteCats: cats, site,
            title: `📍 ${cats.map((c) => labelOf(c, taxOv)).join('、')} (${site.name})`,
            location: site.address ? `${site.name} ${site.address}` : site.name,
            desc: description({
              head: [
                `拠点での収集です。集積所 (ステーション) ではなく、${site.name} へお持ちください。`,
                ...(site.address ? [`所在地: ${site.address}`] : []),
                ...(site.hours ? [`受付: ${site.hours}`] : []),
              ],
              dayNotes: notes, notices: noticesFor(notices, cats), areaNotes,
            }),
            dayNotes: notes,
          });
        }
      }
      // 不明区間は収集日を出さない代わりに、確認を促す案内を 1 件置く。
      // 黙って消すと「収集なし」に見えるため (収集ありの断定と同じ誤り)。
      // 品目だけが不明な区間 (categories) は、その品目名を見出しに出す。
      // 同じ日に通常の収集予定があるので UID を分ける。
      let un = 0;
      for (const u of unknown) {
        const from = new Date(iso(u.from) + 'T00:00:00'), to = new Date(iso(u.to) + 'T00:00:00');
        const partial = u.categories?.length ? u.categories : null;
        rec.events.push({
          day: ymd(from),
          next: ymd(new Date(to.getTime() + 86400000)),
          lastDay: ymd(to),
          uidSuffix: partial ? `-unknown${++un}` : '',
          title: partial
            ? `⚠️ ${partial.map((c) => labelOf(c, taxOv)).join('、')}の収集日は自治体の告知をご確認ください`
            : '⚠️ 収集日は自治体の告知をご確認ください',
          cats: [],
          unknown: true,
          unknownCats: partial,
          note: u.reason,
          desc: description({ dayNotes: [u.reason], notices: partial ? noticesFor(notices, partial) : [], areaNotes }),
        });
      }
      bySlug.set(slug, rec);
    }
  }
  const cityCourses = [];
  for (const [slug, rec] of bySlug) {
    if (slug === 'courses') throw new Error(`${handle}: course "courses" は ics/<handle>/courses.json と衝突する`);
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tecoli//gomi//JP', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    L.push(`X-WR-CALNAME:${esc('ゴミ収集 ' + rec.courseLabel)}`);
    L.push('X-WR-TIMEZONE:Asia/Tokyo');
    for (const ev of rec.events) {
      L.push('BEGIN:VEVENT');
      L.push(`UID:gomi-${handle}-${rec.course}-${ev.day}${ev.uidSuffix ?? ''}@city.tecoli.com`);
      L.push(`DTSTAMP:${rec.dtstamp}`);
      L.push(`DTSTART;VALUE=DATE:${ev.day}`);
      L.push(`DTEND;VALUE=DATE:${ev.next}`);
      L.push(`SUMMARY:${esc(ev.title)}`);
      if (ev.location) L.push(fold(`LOCATION:${esc(ev.location)}`));
      if (ev.desc) L.push(fold(`DESCRIPTION:${esc(ev.desc)}`));
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    const outDir = join(OUT, handle);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, `${slug}.ics`), L.join('\r\n') + '\r\n');
    // 同名 .json — カレンダービュー (calendar.html) 用。日付→種別キーと自治体別ラベル・色
    const usedCats = [...new Set(rec.events.flatMap((ev) => [...ev.cats, ...(ev.siteCats ?? []), ...(ev.unknownCats ?? [])]))];
    const isoDay = (y) => `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6, 8)}`;
    writeFileSync(join(outDir, `${slug}.json`), JSON.stringify({
      city: meta.name_ja, pref, handle,
      course: rec.course, course_name_ja: rec.courseNameJa, areas: rec.areas,
      period: rec.period, yaml_path: rec.yamlPath,
      source_url: rec.sourceUrl,
      labels: Object.fromEntries(usedCats.map((c) => [c, {
        label: taxOv?.[c]?.label ?? vocab[c]?.label ?? c,
        short: taxOv?.[c]?.short ?? vocab[c]?.short ?? c,
        color: vocab[c]?.color ?? '#888',
      }])),
      // days は「収集がある日」だけ。不明区間の案内は混ぜず unknown に分けて出す
      // (days に空配列で入れると「収集なしが確定した日」と区別できなくなる)
      days: Object.fromEntries(rec.events.filter((ev) => ev.cats.length).map((ev) => [isoDay(ev.day), ev.cats])),
      ...(rec.events.some((ev) => ev.unknown) ? {
        unknown: rec.events.filter((ev) => ev.unknown).map((ev) => ({
          from: isoDay(ev.day), to: isoDay(ev.lastDay), reason: ev.note,
          ...(ev.unknownCats ? { categories: ev.unknownCats } : {}),
        })),
      } : {}),
      // 以下は該当するデータがあるときだけ出す (既存の .json を変えないため)
      // 拠点収集: 日付 → [{categories, name, address?, hours?}]。days にも同じ品目が入っている
      ...(rec.events.some((ev) => ev.site) ? {
        sites: rec.events.filter((ev) => ev.site).reduce((acc, ev) => {
          (acc[isoDay(ev.day)] ||= []).push({ categories: ev.siteCats, ...ev.site });
          return acc;
        }, {}),
      } : {}),
      // その日の注記 (rule.note / override.note)
      ...(rec.events.some((ev) => !ev.unknown && ev.dayNotes?.length) ? {
        day_notes: rec.events.filter((ev) => !ev.unknown && ev.dayNotes?.length).reduce((acc, ev) => {
          const k = isoDay(ev.day);
          acc[k] = [...new Set([...(acc[k] || []), ...ev.dayNotes])];
          return acc;
        }, {}),
      } : {}),
      // コースと町全体の備考 ({text, categories?})
      ...(rec.notices?.length ? { notices: rec.notices } : {}),
    }) + '\n');
    if (!/^[a-z0-9-]+$/.test(handle) || !/^[a-z0-9-]+$/.test(slug)) {
      throw new Error(`パスに使えない handle / course: ${handle}/${slug}`);
    }
    const calTitle = `${meta.name_ja} ${rec.courseNameJa ? `${rec.course} (${rec.courseNameJa})` : `コース ${rec.course}`}`;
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
      .replaceAll('{{URL}}', () => `${SITE}/cal/${handle}/${slug}/`)
      .replaceAll('{{TITLE}}', () => htmlEsc(calTitle))
      .replaceAll('{{DESC}}', () => htmlEsc(calDesc)));
    indexRows.push({
      code: meta.code, pref, handle, name_ja: meta.name_ja,
      course: rec.course, course_name_ja: rec.courseNameJa,
      areas: rec.areas.join('；'),
      ics: `${ICS_BASE}/${handle}/${slug}.ics`,
    });
    cityCourses.push({ course: rec.course, slug, name: rec.courseNameJa, areas: rec.areaDetail });
    count++;
  }
  if (!cityCourses.length) continue;
  cityCourses.sort((a, b) => a.course.localeCompare(b.course, 'ja', { numeric: true }));
  writeFileSync(join(OUT, handle, 'courses.json'), JSON.stringify({
    city: meta.name_ja, pref, handle, code: meta.code,
    official_url: meta.source?.index_url || '',
    courses: cityCourses,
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
    .replaceAll('{{NCOURSES}}', () => String(cityCourses.length))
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
