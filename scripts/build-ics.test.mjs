// build-ics の備考・品目別の休止と不明・拠点収集を、一時ディレクトリの架空の自治体で確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { fold, description, noticesFor, normNotices } from './ics-notes.mjs';

const BUILD = fileURLToPath(new URL('./build-ics.mjs', import.meta.url));

// ICS の行折り返しを戻して、プロパティ名 → 値の配列を VEVENT ごとに返す
function events(ics) {
  const lines = ics.split('\r\n').reduce((acc, l) => (l.startsWith(' ') ? (acc[acc.length - 1] += l.slice(1), acc) : [...acc, l]), []);
  const out = [];
  let cur = null;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT') { out.push(cur); cur = null; }
    else if (cur) { const i = l.indexOf(':'); cur[l.slice(0, i).split(';')[0]] = l.slice(i + 1); }
  }
  return out;
}

test('fold: 75 オクテットで折り返し、文字の途中では切らない', () => {
  const line = 'DESCRIPTION:' + 'あ'.repeat(60);
  const parts = fold(line).split('\r\n');
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(Buffer.byteLength(p) <= 75);
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), line);
  assert.equal(fold('SUMMARY:short'), 'SUMMARY:short');
});

test('description / noticesFor: 品目の指定がある備考はその品目の日にだけ出す', () => {
  const ns = normNotices(['全体の備考', { text: '乾電池は日の定め無し', categories: ['hazardous'] }]);
  assert.deepEqual(noticesFor(ns, ['burnable']), ['全体の備考']);
  assert.deepEqual(noticesFor(ns, ['hazardous']), ['全体の備考', '乾電池は日の定め無し']);
  assert.equal(description({}), '');
  assert.equal(description({ dayNotes: ['a'], notices: ['b'], areaNotes: ['町: c'] }), 'a\n\n※ b\n\n地区の注記:\n・町: c');
});

test('build-ics: 備考・品目別休止・品目別不明・拠点収集を ICS と JSON に出す', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'gomi-ics-'));
  try {
    const dir = join(tmp, 'muni', 'testpref', 'test-town');
    mkdirSync(join(dir, '2026-11--2026-11'), { recursive: true });
    writeFileSync(join(dir, 'meta.yaml'), stringify({
      handle: 'test-town', name_ja: 'テスト町', code: '999999',
      notices: ['町全体の備考', { text: '有害ごみは拠点へ', categories: ['hazardous'] }],
    }));
    writeFileSync(join(dir, 'taxonomy.yaml'), stringify({ categories: ['burnable', 'beverage_can', 'hazardous'] }));
    writeFileSync(join(dir, '2026-11--2026-11', 'course-a.yaml'), stringify({
      metadata: {
        city: 'test-town', course: 'a',
        areas: [{ name: '本町' }, { name: '飯沼', note: '所属コースは公式資料から不明' }],
        notices: [{ text: 'カンは第1火曜', categories: ['beverage_can'] }],
        period: '2026-11--2026-11', source: { extracted_at: '2026-12-12' },
      },
      rules: [
        { category: 'burnable', pattern: 'weekly', days: ['TU'] },
        { category: 'beverage_can', pattern: 'monthly_nth', days: ['TU'], occurrences: [1] },
        { category: 'hazardous', pattern: 'monthly_specific', dates: ['2026-11-03', '2026-11-14'],
          site: { name: '付知町リサイクル倉庫', address: '付知町1番地', hours: '8:30〜11:30' } },
      ],
      overrides: [{ date: '2026-11-03', cancelled: true, categories: ['burnable'], note: '祝日は可燃ごみの収集なし' }],
      unknown_periods: [{ from: '2026-11-24', to: '2026-11-24', reason: '可燃の振替日が未告知', categories: ['burnable'] }],
    }));
    execFileSync(process.execPath, [BUILD], {
      env: { ...process.env, GOMI_MUNI_DIR: join(tmp, 'muni'), GOMI_OUT_DIR: tmp }, stdio: 'pipe',
    });
    // 新しい書き方がスキーマを通ること
    const ajv = new Ajv2020({ allErrors: true });
    addFormats(ajv);
    const schema = (f) => ajv.compile(JSON.parse(readFileSync(fileURLToPath(new URL(`../schema/${f}`, import.meta.url)), 'utf8')));
    const { parse } = await import('yaml');
    for (const [f, file] of [['meta.schema.json', 'meta.yaml'], ['schedule.schema.json', '2026-11--2026-11/course-a.yaml']]) {
      const v = schema(f);
      assert.ok(v(parse(readFileSync(join(dir, file), 'utf8'))), `${file}: ${ajv.errorsText(v.errors)}`);
    }
    const evs = events(readFileSync(join(tmp, 'ics', 'test-town', 'a.ics'), 'utf8'));
    const on = (day) => evs.filter((e) => e.DTSTART === day);

    // 11/3: 可燃は休止、カンはステーション、有害は拠点 (別の予定)
    const [st, site] = on('20261103');
    assert.equal(st.SUMMARY, '🗑 飲料缶');
    assert.equal(st.UID, 'gomi-test-town-a-20261103@city.tecoli.com');
    assert.match(st.DESCRIPTION, /祝日は可燃ごみの収集なし/);
    assert.match(st.DESCRIPTION, /※ カンは第1火曜/);
    assert.match(st.DESCRIPTION, /※ 町全体の備考/);
    assert.doesNotMatch(st.DESCRIPTION, /有害ごみは拠点へ/); // 有害の備考はステーションの予定に出さない
    assert.match(st.DESCRIPTION, /・飯沼: 所属コースは公式資料から不明/);
    assert.equal(site.SUMMARY, '📍 有害ごみ (付知町リサイクル倉庫)');
    assert.equal(site.UID, 'gomi-test-town-a-20261103-site1@city.tecoli.com');
    assert.equal(site.LOCATION, '付知町リサイクル倉庫 付知町1番地');
    assert.match(site.DESCRIPTION, /拠点での収集です/);
    assert.match(site.DESCRIPTION, /受付: 8:30〜11:30/);
    assert.match(site.DESCRIPTION, /※ 有害ごみは拠点へ/);

    // 11/14 (土): 拠点収集だけの日はステーションの予定を作らない
    assert.deepEqual(on('20261114').map((e) => e.SUMMARY), ['📍 有害ごみ (付知町リサイクル倉庫)']);
    // 11/10: 備考の無い品目だけの日も、町全体の備考と地区の注記は出る
    assert.equal(on('20261110')[0].SUMMARY, '🗑 可燃ごみ');

    // 11/24: 可燃だけ不明 → 収集予定は無く、品目名つきの案内を別 UID で置く
    const unk = on('20261124');
    assert.equal(unk.length, 1);
    assert.equal(unk[0].SUMMARY, '⚠️ 可燃ごみの収集日は自治体の告知をご確認ください');
    assert.equal(unk[0].UID, 'gomi-test-town-a-20261124-unknown1@city.tecoli.com');
    assert.match(unk[0].DESCRIPTION, /可燃の振替日が未告知/);

    const json = JSON.parse(readFileSync(join(tmp, 'ics', 'test-town', 'a.json'), 'utf8'));
    assert.deepEqual(json.days['2026-11-03'], ['beverage_can', 'hazardous']);
    assert.deepEqual(json.days['2026-11-14'], ['hazardous']);
    assert.equal(json.days['2026-11-24'], undefined);
    assert.deepEqual(json.sites['2026-11-03'], [{ categories: ['hazardous'], name: '付知町リサイクル倉庫', address: '付知町1番地', hours: '8:30〜11:30' }]);
    assert.deepEqual(json.unknown, [{ from: '2026-11-24', to: '2026-11-24', reason: '可燃の振替日が未告知', categories: ['burnable'] }]);
    assert.deepEqual(json.day_notes['2026-11-03'], ['祝日は可燃ごみの収集なし']);
    assert.equal(json.notices.length, 3);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
