import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { diffRange } from '../../_lib/verify.mjs';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { HERE, OUT, PERIOD, readJson, categories, extract } from './common.mjs';
const raw = extract();
const samples = readJson(join(HERE,'visual-samples.json'));
let visualDays = 0;
for (const [slug,months] of Object.entries(samples)) for (const [month,cats] of Object.entries(months)) {
  for (const [date,actual] of Object.entries(raw[slug]).filter(([d])=>d.startsWith(month))) {
    const expected = Object.keys(cats).filter(c=>cats[c].includes(Number(date.slice(-2)))).sort().join('') || '-';
    assert.equal(actual,expected,`${slug} ${date}: visual PDF transcription`);
    visualDays++;
  }
}
let days = 0, pairs = 0;
const docs = readdirSync(join(OUT,PERIOD)).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(join(OUT,PERIOD,f),'utf8')));
assert.equal(docs.length,21);
for (const doc of docs) {
  const id = doc.metadata.course;
  const slug = Object.keys(raw).find(s=>Number(s.match(/\d+$/)[0])===Number(id));
  const expected = slug ? new Map(Object.entries(raw[slug]).map(([d,c])=>[d,categories(c)])) : new Map(periodDates(PERIOD).map(d=>[d,[1,4].includes(new Date(`${d}T00:00:00`).getDay())?['burnable','paper']:[]]));
  assert.deepEqual(diffRange(PERIOD,doc.rules,doc.overrides,expected),[],`re-expansion course ${id}`);
  days += expected.size;
  pairs += [...expected.values()].reduce((n,c)=>n+c.length,0);
}
// Check the comparator rejects deletion, addition, and wrong category in generated rules.
const base = docs.find(d=>d.metadata.course==='20');
const expected = expandRange(PERIOD,base.rules,base.overrides);
const removed = structuredClone(base); removed.rules = removed.rules.filter(r=>r.category!=='paper');
assert(diffRange(PERIOD,removed.rules,removed.overrides,expected).length>0);
const added = structuredClone(base); added.rules.push({category:'paper',pattern:'weekly',days:['SU']});
assert(diffRange(PERIOD,added.rules,added.overrides,expected).length>0);
const wrong = structuredClone(base); wrong.rules.find(r=>r.category==='paper').category='plastic';
assert(diffRange(PERIOD,wrong.rules,wrong.overrides,expected).length>0);
console.log(JSON.stringify({courses:docs.length,areas:docs.reduce((n,d)=>n+d.metadata.areas.length,0),visualDays,visualMismatches:0,reexpandedDays:days,dateCategoryPairs:pairs,mutationTests:3,independentSource:false},null,2));
