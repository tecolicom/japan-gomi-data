import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expandRange } from '../../_lib/schedule.mjs';
import { HERE, OUT, PERIOD } from './common.mjs';
const dir = join(HERE,'../../../ics/sakata');
let count = 0;
const ids = [...Array.from({length:20},(_,i)=>String(i+1)),'tobishima'];
const all = new Map();
for (const id of ids) {
  const doc = parse(readFileSync(join(OUT,PERIOD,`course-${id}.yaml`),'utf8'));
  const expected = expandRange(PERIOD,doc.rules,doc.overrides);
  const text = readFileSync(join(dir,`${id}.ics`),'utf8').replace(/\r\n[ \t]/g,'');
  const events = new Map();
  for (const block of text.split('BEGIN:VEVENT\r\n').slice(1)) {
    const date = block.match(/DTSTART;VALUE=DATE:(\d{8})/)[1].replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3');
    assert(!events.has(date),`duplicate event ${id}/${date}`);
    assert(date>='2026-04-01'&&date<='2027-03-31');
    events.set(date,block.match(/SUMMARY:([^\r\n]+)/)[1]);
  }
  assert.deepEqual([...events.keys()].sort(),[...expected.keys()].sort(),`ICS dates ${id}`);
  all.set(id,events); count += events.size;
}
assert.equal(all.get('1').get('2026-05-13'),'🗑 紙類資源');
assert.equal(all.get('1').get('2026-08-31'),'🗑 ペットボトル');
assert.equal(all.get('3').get('2026-08-31'),'🗑 埋立ごみ');
assert.equal(all.get('17').get('2026-10-21'),'🗑 飲料缶、びん、スプレー缶、金属ごみ、紙類資源');
assert.equal(all.get('20').get('2027-01-09'),'🗑 紙類資源');
assert.equal(all.get('20').get('2027-01-27'),'🗑 水銀を含むごみ');
assert(!all.get('1').has('2027-01-01'));
assert.equal(all.get('tobishima').get('2026-04-02'),'🗑 もやすごみ、紙類資源');
assert(!all.get('tobishima').has('2026-04-07')); // Ship transfer date, not a station day.
console.log(`ICS: ${ids.length} files / ${count} events; all dates in range and matched, 9 label/boundary checks passed`);
