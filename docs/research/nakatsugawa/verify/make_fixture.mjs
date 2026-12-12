// verify_yaml.mjs の自己テスト用: truth.json から course YAML を合成 (mutate=1 で 1 箇所改変)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [, , ROOT, TRUTH, OUT, MUT] = process.argv;
const { stringify } = await import(pathToFileURL(ROOT + '/node_modules/yaml/dist/index.js'));
const RES = ['pet_bottle', 'beverage_can', 'glass_bottle', 'metal'];
for (const t of JSON.parse(readFileSync(TRUTH, 'utf8')).courses) {
  const dates = {};
  const add = (c, k) => (dates[c] ||= []).push(k);
  for (const r of t.rows) r.days.forEach((d, i) => {
    if (d == null || r.kind === 'WH') return;
    const mo = (i + 3) % 12 + 1, y = mo >= 4 ? 2026 : 2027;
    const k = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cats = { NB: ['non_burnable'], HAZ: ['hazardous'], NBRES: ['non_burnable', ...RES],
      RES: t.course <= 12 ? [...RES, 'hazardous'] : RES }[r.kind];
    cats.forEach((c) => add(c, k));
  });
  if (MUT && t.course === 4) dates.non_burnable[0] = '2026-04-02';
  const rules = [{ category: 'burnable', pattern: 'weekly', days: t.burnable.split(',') },
    ...Object.entries(dates).map(([c, ds]) => ({ category: c, pattern: 'monthly_specific', dates: ds.sort() }))];
  const ov = t.burnable === 'MO,TH' ? '2026-12-31' : '2027-01-01';
  writeFileSync(`${OUT}/course-${String(t.course).padStart(2, '0')}.yaml`, stringify({
    metadata: { city: 'nakatsugawa', course: String(t.course), course_name_ja: t.name_ja, areas: [], period: '2026-04--2027-03',
      source: { source_url: 'https://x/' + (t.course <= 12 ? 'R8nakatsutiku.pdf' : 'R8keihokutiku.pdf') } },
    rules, overrides: [{ date: ov, cancelled: true }] }));
}
