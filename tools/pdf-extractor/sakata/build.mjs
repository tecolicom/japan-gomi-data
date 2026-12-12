import { join } from 'node:path';
import { loadPinnedAbr } from './pinned-abr.mjs';
import { checkRaw, checkSources, checkDocs, exactKeys, COURSE_IDS } from './coverage.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { periodDates, cancelledOverrides } from '../../_lib/schedule.mjs';
import { diffRange } from '../../_lib/verify.mjs';
import { districtAreas } from './areas.mjs';
import { HERE, OUT, PERIOD, CAT_ORDER, readJson, categories, extract } from './common.mjs';
const extractedAt = process.env.EXTRACTED_AT;
if (!extractedAt) throw new Error('EXTRACTED_AT is required');
const sources = readJson(join(HERE,'cache/sources.json'));
checkSources(sources);
const towns = loadPinnedAbr();
const raw = extract();
checkRaw(raw);
const dates = periodDates(PERIOD);
// Visual transcription of the pinned PDFs' top-right 収集地区名 boxes.
const courseNames = readJson(join(HERE,'course-names.json'));
exactKeys(Object.keys(courseNames),COURSE_IDS.filter(id=>id!=='tobishima'),'PDF course names');
const docs = sources.map(s => {
  const island = s.slug.endsWith('tobishima');
  const course = island ? 'tobishima' : String(Number(s.slug.match(/(\d+)$/)[1]));
  const events = island ? new Map(dates.map(d=>[d,[1,4].includes(new Date(`${d}T00:00:00`).getDay()) ? ['burnable','paper'] : []])) : new Map(Object.entries(raw[s.slug]).map(([d,c])=>[d,categories(c)]));
  const {rules,stopDays} = classifyRules({dates,events,catOrder:CAT_ORDER});
  const overrides = cancelledOverrides(rules,stopDays,'公式カレンダーで収集なし（年始休止）');
  if (diffRange(PERIOD,rules,overrides,events).length) throw new Error(`Re-expansion mismatch ${course}`);
  return courseDoc({city:'sakata',course,courseNameJa:island?'飛島地区（ステーション収集のみ）':courseNames[course],areas:districtAreas(HERE,s.slug,towns),period:PERIOD,source:{
    source_url:s.url,pdf_url:s.pdf_url,edition_ja:'令和8年度ごみカレンダー',extracted_at:extractedAt,extracted_by:'GPT-6',
    verified_by:island?'GPT-6（公式PDFの月・木曜ステーション排出の記載を目視確認。船の中継予定日は対象外）':'GPT-6（公式PDF画素抽出の再展開全日一致、全20地区の8月等を同一PDFの目視転記と照合。独立ソース照合ではない。詳細はextractor README）'
  },rules,overrides});
});
checkDocs(docs);
console.log(`generated ${writeCourses(OUT,PERIOD,docs)} courses / ${docs.reduce((n,d)=>n+d.metadata.areas.length,0)} areas`);
