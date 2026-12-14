// course YAML を正典 schedule.mjs で展開し {course: {areas, cal}} を出す
import fs from 'node:fs'; import path from 'node:path';
const [repo, dir, outFile] = process.argv.slice(2);
const { parse } = await import(path.join(repo,'node_modules/yaml/dist/index.js'));
const { expandRange } = await import(path.join(repo,'tools/_lib/schedule.mjs'));
const out = {};
for (const f of fs.readdirSync(dir).filter(f=>f.endsWith('.yaml'))) {
  const y = parse(fs.readFileSync(path.join(dir,f),'utf8'));
  const m = y.metadata;
  const cal = Object.fromEntries([...expandRange(m.period, y.rules, y.overrides, y.unknown_periods)].map(([k,v])=>[k,[...v].sort()]));
  out[m.course] = { name: m.course_name_ja, areas: m.areas.map(a=>typeof a==='string'?a:a.name), notes: m.areas.map(a=>a.note).filter(Boolean), cal, unknown: y.unknown_periods || [] };
}
fs.writeFileSync(outFile, JSON.stringify(out));
