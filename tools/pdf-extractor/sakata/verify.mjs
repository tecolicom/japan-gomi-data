import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { diffRange } from '../../_lib/verify.mjs';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { HERE, OUT, PERIOD, readJson, categories, extract } from './common.mjs';
import { checkRaw, checkDocs, checkSamples, DATES, SLUGS } from './coverage.mjs';
import { runGuardTests } from './guard-tests.mjs';
const raw = extract();
checkRaw(raw);
const samples = readJson(join(HERE,'visual-samples.json'));
const expectedVisualDays = checkSamples(samples);
let visualDays = 0;
for (const [slug,months] of Object.entries(samples)) for (const [month,cats] of Object.entries(months)) {
  for (const [date,actual] of DATES.filter(d=>d.startsWith(month)).map(d=>[d,raw[slug][d]])) {
    const expected = Object.keys(cats).filter(c=>cats[c].includes(Number(date.slice(-2)))).sort().join('') || '-';
    assert.equal(actual,expected,`${slug} ${date}: visual PDF transcription`);
    visualDays++;
  }
}
assert.equal(visualDays,expectedVisualDays);
let days = 0, pairs = 0;
const docs = readdirSync(join(OUT,PERIOD)).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(join(OUT,PERIOD,f),'utf8')));
checkDocs(docs);
const courseNames = readJson(join(HERE,'course-names.json'));
for (const doc of docs.filter(d=>d.metadata.course!=='tobishima')) assert.equal(doc.metadata.course_name_ja,courseNames[doc.metadata.course],'PDF header course name');
const areas = docs.flatMap(d=>d.metadata.areas);
assert.equal(areas.filter(a=>a.yomi).length,159,'ABR reading coverage');
for (const [name,yomi] of [['駅東一丁目','えきひがし1'],['砂越','さごし'],['飛島地区','とびしまちく']]) assert.equal(areas.find(a=>a.name===name)?.yomi,yomi);
assert.equal(areas.find(a=>a.name==='郡鏡').yomi,undefined,'Do not guess the disputed name');
for (const doc of docs) {
  const id = doc.metadata.course;
  const island = id === 'tobishima';
  const slug = island ? null : SLUGS[Number(id)-1];
  const expected = !island ? new Map(Object.entries(raw[slug]).map(([d,c])=>[d,categories(c)])) : new Map(periodDates(PERIOD).map(d=>[d,[1,4].includes(new Date(`${d}T00:00:00`).getDay())?['burnable','paper']:[]]));
  assert.deepEqual(diffRange(PERIOD,doc.rules,doc.overrides,expected),[],`re-expansion course ${id}`);
  days += expected.size;
  pairs += [...expected.values()].reduce((n,c)=>n+c.length,0);
}
// Check the comparator rejects deletion, addition, and wrong category in generated rules.
const base = docs.find(d=>d.metadata.course==='20');
const expected = expandRange(PERIOD,base.rules,base.overrides);
const removed = structuredClone(base); removed.rules = removed.rules.filter(r=>r.category!=='paper');
assert.notDeepEqual(removed.rules,base.rules,'removed: mutation changed the rules');
assert(diffRange(PERIOD,removed.rules,removed.overrides,expected).length>0);
const added = structuredClone(base); added.rules.push({category:'paper',pattern:'weekly',days:['SU']});
assert.notDeepEqual(added.rules,base.rules,'added: mutation changed the rules');
assert(diffRange(PERIOD,added.rules,added.overrides,expected).length>0);
const wrong = structuredClone(base); wrong.rules.find(r=>r.category==='paper').category='plastic';
assert.notDeepEqual(wrong.rules,base.rules,'wrong: mutation changed the rules');
assert(diffRange(PERIOD,wrong.rules,wrong.overrides,expected).length>0);
assert.equal(days,7665,'re-expansion day coverage');
const guardTests = runGuardTests({raw,samples,docs});
console.log(JSON.stringify({guardTests,courses:docs.length,areas:docs.reduce((n,d)=>n+d.metadata.areas.length,0),visualDays,visualMismatches:0,reexpandedDays:days,dateCategoryPairs:pairs,mutationTests:3,independentSource:false},null,2));
