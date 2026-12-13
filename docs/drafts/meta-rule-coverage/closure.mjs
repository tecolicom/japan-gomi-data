// 自治体ごとに、休業の情報がデータにどう残っているかを一覧する。
// monthly_specific の本数・品目差し替え override・全日休止の日・unknown_periods を出す。
// 使い方: node closure.mjs <repo-root> [<repo-root> ...]
import fs from 'node:fs'; import path from 'node:path'; import YAML from 'yaml';
const roots = process.argv.slice(2); const m = new Map();
for (const root of roots) { const base = path.join(root,'municipalities');
 for (const pref of fs.readdirSync(base)) { const pd=path.join(base,pref); if(!fs.statSync(pd).isDirectory()) continue;
  for (const h of fs.readdirSync(pd)) { const hd=path.join(pd,h); if(!fs.statSync(hd).isDirectory()) continue;
   for (const per of fs.readdirSync(hd)) { if(!/^\d{4}-\d{2}--/.test(per)) continue;
    const s = { courses:0, ms:0, rules:0, cancelAll:new Set(), cancelCat:0, addCat:0, unknown:new Set(), unknownCat:0 };
    for (const f of fs.readdirSync(path.join(hd,per))) { if(!f.startsWith('course-')) continue; s.courses++;
     const y=YAML.parse(fs.readFileSync(path.join(hd,per,f),'utf8'));
     for (const r of y.rules||[]) { s.rules++; if (r.pattern==='monthly_specific') s.ms++; }
     for (const o of y.overrides||[]) { const d=String(o.date instanceof Date?o.date.toISOString().slice(0,10):o.date);
       if (o.cancelled && !o.categories) s.cancelAll.add(d.slice(5)); else if (o.cancelled) s.cancelCat++; else if (o.category) s.addCat++; }
     for (const u of y.unknown_periods||[]) { const a=x=>String(x instanceof Date?x.toISOString().slice(0,10):x).slice(5); if (u.categories) s.unknownCat++; else s.unknown.add(a(u.from)+'〜'+a(u.to)); }
    }
    m.set(h, { per, ...s, cancelAll:[...s.cancelAll].sort(), unknown:[...s.unknown] });
 }}}}
for (const [h,s] of [...m].sort()) console.log(`${h.padEnd(22)} ${s.per} c=${s.courses} rules=${s.rules} ms=${s.ms} add=${s.addCat} cancelDays=${s.cancelAll.length} [${s.cancelAll.slice(0,12).join(' ')}${s.cancelAll.length>12?' …':''}] unknown=${s.unknown.join(',')}`);
