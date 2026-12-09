import assert from 'node:assert/strict';
import { periodDates } from '../../_lib/schedule.mjs';
import { PERIOD, CODES } from './common.mjs';
export const SLUGS = [...Array.from({length:15},(_,i)=>`gomi_cl_s${String(i+1).padStart(2,'0')}`),'gomi_cl_y16','gomi_cl_y17','gomi_cl_m18','gomi_cl_h19','gomi_cl_h20'];
export const COURSE_IDS = [...Array.from({length:20},(_,i)=>String(i+1)),'tobishima'];
export const DATES = periodDates(PERIOD);
export const SAMPLE_MONTHS = Object.fromEntries(SLUGS.map(slug=>[slug,slug==='gomi_cl_h20'?[...new Set(DATES.map(d=>d.slice(0,7)))]:['2026-08','2027-01',...(slug==='gomi_cl_y17'?['2026-10']:[])]]));
export function exactKeys(actual,expected,label) {
  assert.deepEqual([...actual].sort(),[...expected].sort(),label);
}
export function checkRaw(raw) {
  exactKeys(Object.keys(raw),SLUGS,'extracted district coverage');
  for(const slug of SLUGS) {
    exactKeys(Object.keys(raw[slug]),DATES,`${slug}: full date coverage (including empty days)`);
    for(const value of Object.values(raw[slug])) assert(['-',...Object.keys(CODES),'PR'].includes(value),`unknown color code ${value}`);
  }
}
export function checkSources(sources) {
  exactKeys(sources.map(s=>s.slug),[...SLUGS,'gomi_cl_tobishima'],'source district coverage');
}
export function checkDocs(docs) {
  exactKeys(docs.map(d=>d.metadata.course),COURSE_IDS,'course IDs (duplicates, missing and unknown IDs rejected)');
  for(const doc of docs) {
    assert.equal(doc.metadata.city,'sakata');
    assert.equal(doc.metadata.period,PERIOD);
  }
}
export function checkSamples(samples) {
  exactKeys(Object.keys(samples),SLUGS,'visual sample district coverage');
  let months=0,days=0;
  for(const slug of SLUGS) {
    exactKeys(Object.keys(samples[slug]),SAMPLE_MONTHS[slug],`${slug}: visual sample month coverage`);
    for(const [month,cats] of Object.entries(samples[slug])) {
      const valid = DATES.filter(d=>d.startsWith(month));
      months++; days+=valid.length;
      for(const [cat,ds] of Object.entries(cats)) {
        assert(Object.hasOwn(CODES,cat),`unknown sample category ${cat}`);
        assert(Array.isArray(ds));
        assert.equal(new Set(ds).size,ds.length,`${slug}/${month}: duplicate sample day`);
        for(const day of ds) assert(Number.isInteger(day)&&valid.includes(`${month}-${String(day).padStart(2,'0')}`),`invalid sample date ${month}/${day}`);
      }
    }
  }
  assert.equal(months,51,'visual sample months');
  assert.equal(days,1574,'visual sample days');
  return days;
}
