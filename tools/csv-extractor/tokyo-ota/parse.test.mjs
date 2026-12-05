// parse.mjs の単体テスト (実例は一次ソース・照合ソースの実表記)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChomeCell, parseWeeklyCell, parseFunenCell, rowToRules, banchiNorm } from './parse.mjs';

test('丁目: 全域', () => {
  assert.deepEqual(parseChomeCell('全域'), [{ chome: null, banchi: null }]);
});

test('丁目: 列挙', () => {
  assert.deepEqual(parseChomeCell('1丁目・2丁目・4丁目'), [
    { chome: 1, banchi: null }, { chome: 2, banchi: null }, { chome: 4, banchi: null },
  ]);
});

test('丁目: 省略形 "1・4丁目" (PDF)', () => {
  assert.deepEqual(parseChomeCell('1・4丁目・5丁目'), [
    { chome: 1, banchi: null }, { chome: 4, banchi: null }, { chome: 5, banchi: null },
  ]);
});

test('丁目: 括弧は直前の 1 丁目にだけかかる (池上)', () => {
  assert.deepEqual(
    parseChomeCell('3丁目・5丁目〔1～22番・25番・26番〕\n6丁目・7丁目〔1～23番・25番・26番・29番〕\n8丁目〔1～19番〕'),
    [
      { chome: 3, banchi: null },
      { chome: 5, banchi: '1～22番・25番・26番' },
      { chome: 6, banchi: null },
      { chome: 7, banchi: '1～23番・25番・26番・29番' },
      { chome: 8, banchi: '1～19番' },
    ]);
});

test('丁目: 括弧内の括弧 (号レベルの分割)', () => {
  const segs = parseChomeCell('7丁目〔7番（6～19号）〕');
  assert.deepEqual(segs, [{ chome: 7, banchi: '7番（6～19号）' }]);
});

test('丁目: 全域（…）は丁目列挙として読む (PDF/事務所別)', () => {
  assert.deepEqual(parseChomeCell('全域（1丁目・2丁目）'), [
    { chome: 1, banchi: null }, { chome: 2, banchi: null },
  ]);
});

test('丁目: 年末年始一覧の表記 (半角括弧・全角数字・から)', () => {
  assert.deepEqual(parseChomeCell('5丁目 [9から11番、14番]'), [
    { chome: 5, banchi: '9から11番、14番' },
  ]);
});

test('丁目: 未知の表記は throw', () => {
  assert.throws(() => parseChomeCell('字丁目なし'));
});

test('週次セル', () => {
  assert.deepEqual(parseWeeklyCell('水曜'), ['WE']);
  assert.deepEqual(parseWeeklyCell('月曜\n木曜'), ['MO', 'TH']);
  assert.deepEqual(parseWeeklyCell('月・木'), ['MO', 'TH']);
});

test('不燃セル: 3 系統の表記', () => {
  const want = { occurrences: [2, 4], days: ['FR'] };
  assert.deepEqual(parseFunenCell('第2第4\n金曜'), want);
  assert.deepEqual(parseFunenCell('2・4 金'), want);
  assert.deepEqual(parseFunenCell('第2･4金'), want);
});

test('banchiNorm: 表記ゆれの吸収 (照合ソースとの突合用)', () => {
  // 号グループの後の区切りは PDF の改行で落ちることがある
  assert.equal(banchiNorm('25番（1～9号・20～30号）・26番'), banchiNorm('25番（1～9号・20～30号）26番'));
  // PDF 抽出で中点が '.' に化ける
  assert.equal(banchiNorm('18・19番・21～53番'), banchiNorm('18・19番.21～53番'));
  // 年末年始一覧の「から」表記
  assert.equal(banchiNorm('1から22番'), banchiNorm('1～22番'));
});

test('rowToRules: 資源は 5 種別が days を共有する', () => {
  const rules = rowToRules({
    plastic: '水曜', resource: '土曜', burnable: '月曜\n木曜', non_burnable: '第2第4\n金曜',
  });
  const byCat = new Map(rules.map((r) => [r.category, r]));
  assert.deepEqual(byCat.get('burnable').days, ['MO', 'TH']);
  assert.deepEqual(byCat.get('non_burnable'), {
    category: 'non_burnable', pattern: 'monthly_nth', occurrences: [2, 4], days: ['FR'],
  });
  for (const c of ['paper', 'glass_bottle', 'beverage_can', 'pet_bottle', 'spray_can']) {
    assert.equal(byCat.get(c).days, byCat.get('paper').days);
    assert.deepEqual(byCat.get(c).days, ['SA']);
  }
  assert.deepEqual(byCat.get('plastic').days, ['WE']);
});
