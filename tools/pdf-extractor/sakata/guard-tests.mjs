import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERE, readJson } from './common.mjs';
import { checkRaw, checkDocs, checkSamples, checkSources } from './coverage.mjs';
import { abrLock, checkAbrBytes, loadPinnedAbr } from './pinned-abr.mjs';
export function runGuardTests({raw,samples,docs}) {
  let count=0;
  const rejects = (original,mutate,check,pattern) => {
    const changed=structuredClone(original);
    mutate(changed);
    assert.notDeepEqual(changed,original,'mutation actually changed the input');
    assert.throws(()=>check(changed),pattern);
    count++;
  };
  rejects(raw,r=>delete r.gomi_cl_s01,checkRaw,/district coverage/);
  rejects(raw,r=>delete r.gomi_cl_s01['2026-04-02'],checkRaw,/full date coverage/); // empty day, previously could be invisible
  rejects(raw,r=>r.gomi_cl_s01['2027-04-01']='-',checkRaw,/full date coverage/);
  rejects(docs,d=>d.pop(),checkDocs,/course IDs/);
  rejects(docs,d=>d.find(x=>x.metadata.course==='tobishima').metadata.course='unknown',checkDocs,/course IDs/);
  rejects(docs,d=>d.find(x=>x.metadata.course==='2').metadata.course='1',checkDocs,/course IDs/);
  rejects(samples,s=>delete s.gomi_cl_s01,checkSamples,/district coverage/);
  rejects(samples,s=>delete s.gomi_cl_s01['2027-01'],checkSamples,/month coverage/);
  rejects(samples,s=>{s.gomi_cl_s01['2026-07']=s.gomi_cl_s01['2026-08'];delete s.gomi_cl_s01['2026-08'];},checkSamples,/month coverage/);
  rejects(samples,s=>s.gomi_cl_s01['2026-08'].P.push(32),checkSamples,/invalid sample date/);
  const sources=readJson(join(HERE,'cache/sources.json'));
  checkSources(sources);
  rejects(sources,s=>s.pop(),checkSources,/source district coverage/);
  const bytes=readFileSync(join(HERE,'../../..',abrLock.path));
  checkAbrBytes(bytes);
  const altered=Buffer.from(bytes); altered[0]^=1;
  assert.throws(()=>checkAbrBytes(altered),/ABR release changed/); count++;
  assert.equal(loadPinnedAbr().length,2138);
  return count;
}
