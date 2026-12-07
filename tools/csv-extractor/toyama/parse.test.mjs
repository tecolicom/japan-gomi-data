// 富山市 parse.mjs の単体テスト (node --test)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOccurrences, headerToRules, gridToCategories, computeOverrides, parseTownH3, buildAreas } from './parse.mjs';

test('parseOccurrences: リスト・範囲・単独', () => {
  assert.deepEqual(parseOccurrences('第2・4'), [2, 4]);
  assert.deepEqual(parseOccurrences('１・３'), [1, 3]);
  assert.deepEqual(parseOccurrences('第1～4'), [1, 2, 3, 4]);
  assert.deepEqual(parseOccurrences('3'), [3]);
  assert.throws(() => parseOccurrences(''));
});

test('headerToRules: 週次・月次・複合セル', () => {
  const rules = headerToRules([
    { name: '燃やせるごみ （可燃）', freq: '週2回収集', nth: '火・金', dow: '' },
    { name: 'プラスチック資源 （プラ）\nペットボトル（ペット）', freq: '月4回収集', nth: '第1～4', dow: '水' },
    { name: ' ※ 空き缶の回収については、地区センターにお問い合わせください。', freq: '', nth: '', dow: '' },
  ], new Map());
  const byCat = new Map(rules.map((r) => [r.category, r]));
  assert.deepEqual(byCat.get('burnable'), { category: 'burnable', pattern: 'weekly', days: ['TU', 'FR'] });
  assert.deepEqual(byCat.get('plastic'), { category: 'plastic', pattern: 'monthly_nth', occurrences: [1, 2, 3, 4], days: ['WE'] });
  assert.deepEqual(byCat.get('pet_bottle'), { category: 'pet_bottle', pattern: 'monthly_nth', occurrences: [1, 2, 3, 4], days: ['WE'] });
});

test('headerToRules: 細入型 (頻度セルに回数だけ) ', () => {
  const rules = headerToRules([
    { name: '紙　類　（紙）', freq: '1', nth: '', dow: '日' },
  ], new Map());
  assert.deepEqual(rules[0], { category: 'paper', pattern: 'monthly_nth', occurrences: [1], days: ['SU'] });
});

test('headerToRules: 年4回 → monthly_specific', () => {
  const grid = new Map([
    ['2026-06-26', new Set(['paper'])],
    ['2026-08-28', new Set(['paper'])],
    ['2026-11-27', new Set(['paper'])],
    ['2026-12-25', new Set(['paper'])],
  ]);
  const rules = headerToRules([
    { name: '紙　類　（紙）', freq: '年4回収集', nth: '4', dow: '金' },
  ], grid);
  assert.deepEqual(rules[0], {
    category: 'paper', pattern: 'monthly_specific',
    dates: ['2026-06-26', '2026-08-28', '2026-11-27', '2026-12-25'],
  });
});

test('headerToRules: 規則の無い品目は一致する規則を共有する', () => {
  // 長岡地区の「不燃(缶)」: 空き缶のヘッダ規則は無いが、不燃と同じ日に缶が出る
  const header = [
    { name: '燃やせないごみ（不燃）', freq: '月2回収集', nth: '第1・3', dow: '水' },
  ];
  const grid = new Map();
  for (let d = new Date(Date.UTC(2026, 3, 1)); d < new Date(Date.UTC(2027, 3, 1)); d.setUTCDate(d.getUTCDate() + 1)) {
    const occ = Math.floor((d.getUTCDate() - 1) / 7) + 1;
    if (d.getUTCDay() === 3 && (occ === 1 || occ === 3)) {
      grid.set(d.toISOString().slice(0, 10), new Set(['non_burnable', 'beverage_can']));
    }
  }
  const rules = headerToRules(header, grid);
  const can = rules.find((r) => r.category === 'beverage_can');
  assert.equal(can.pattern, 'monthly_nth');
  assert.deepEqual(can.occurrences, [1, 3]);
  assert.equal(can._sharedFrom, 'non_burnable');
});

test('computeOverrides: 全休・再定義・月次打ち消し', () => {
  const rules = [
    { category: 'burnable', pattern: 'weekly', days: ['MO', 'TH'] },
    { category: 'paper', pattern: 'monthly_nth', occurrences: [3], days: ['TU'] },
    { category: 'plastic', pattern: 'monthly_nth', occurrences: [1, 2, 3, 4], days: ['TU'] },
  ];
  // 規則どおりのグリッドを全面生成してから、3 か所だけ実日付の事情を入れる
  const grid = new Map();
  for (let d = new Date(Date.UTC(2026, 3, 1)); d < new Date(Date.UTC(2027, 3, 1)); d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay(), occ = Math.floor((d.getUTCDate() - 1) / 7) + 1;
    const cats = new Set();
    if (dow === 1 || dow === 4) cats.add('burnable');
    if (dow === 2 && occ <= 4) cats.add('plastic');
    if (dow === 2 && occ === 3) cats.add('paper');
    if (cats.size) grid.set(iso, cats);
  }
  grid.delete('2026-05-04'); // 月曜の祝日: 全休
  grid.get('2026-05-19').delete('paper'); // 第3火の紙が
  grid.get('2026-05-26').add('paper'); //    第4火へ移動
  const { overrides, stats } = computeOverrides(rules, grid);
  assert.deepEqual(overrides.filter((o) => o.date === '2026-05-04'),
    [{ date: '2026-05-04', cancelled: true, note: '収集なし' }]);
  assert.deepEqual(overrides.filter((o) => o.date === '2026-05-19'),
    [{ date: '2026-05-19', category: 'plastic', note: 'カレンダー実日付' }]);
  assert.deepEqual(overrides.filter((o) => o.date === '2026-05-26').map((o) => o.category),
    ['plastic', 'paper']);
  assert.equal(overrides.length, 4);
  assert.equal(stats.cancelled, 1);
});

test('computeOverrides: 月次品目が消えて週次だけ残る日は category: null', () => {
  const rules = [
    { category: 'burnable', pattern: 'weekly', days: ['MO'] },
    { category: 'paper', pattern: 'monthly_nth', occurrences: [4], days: ['MO'] },
  ];
  const grid = new Map();
  for (let d = new Date(Date.UTC(2026, 3, 1)); d < new Date(Date.UTC(2027, 3, 1)); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 1) continue;
    const iso = d.toISOString().slice(0, 10);
    const cats = new Set(['burnable']);
    if (Math.floor((d.getUTCDate() - 1) / 7) + 1 === 4) cats.add('paper');
    grid.set(iso, cats);
  }
  grid.get('2026-11-23').delete('paper'); // 勤労感謝の日: 可燃はあるが紙は前週へ
  grid.get('2026-11-16').add('paper');
  const { overrides } = computeOverrides(rules, grid);
  assert.deepEqual(overrides.filter((o) => o.date === '2026-11-23'),
    [{ date: '2026-11-23', category: null, note: 'カレンダー実日付' }]);
  assert.deepEqual(overrides.filter((o) => o.date === '2026-11-16').map((o) => o.category), ['paper']);
});

test('computeOverrides: 週次品目が違う日は throw', () => {
  const rules = [{ category: 'burnable', pattern: 'weekly', days: ['MO'] }];
  const grid = new Map([['2026-04-07', new Set(['burnable'])]]); // 火曜に可燃 (規則外)
  assert.throws(() => computeOverrides(rules, grid), /週次品目が規則と違う/);
});

test('gridToCategories: 略称 → 正典語彙、未知は throw', () => {
  const m = gridToCategories({ '2026-04-01': ['可燃', 'プラ', 'ペット'] });
  assert.deepEqual([...m.get('2026-04-01')], ['burnable', 'plastic', 'pet_bottle']);
  assert.throws(() => gridToCategories({ '2026-04-01': ['謎'] }), /未知の略称/);
});

test('parseTownH3: 基本・丁目・複合読み・区分割・読みなし', () => {
  assert.deepEqual(parseTownH3('相生町（あいおいちょう）'), { name: '相生町', yomi: 'あいおいちょう' });
  assert.deepEqual(parseTownH3('綾田町（あいでんまち）一丁目'), { name: '綾田町1丁目', yomi: 'あいでんまち1' });
  assert.deepEqual(parseTownH3('朝菜町（あさなちょう）1丁目'), { name: '朝菜町1丁目', yomi: 'あさなちょう1' });
  assert.deepEqual(parseTownH3('呉羽（くれは）つつじが丘（おか）'), { name: '呉羽つつじが丘', yomi: 'くれはつつじがおか' });
  assert.deepEqual(parseTownH3('桜谷（さくらだに）みどり町（ちょう）一丁目'), { name: '桜谷みどり町1丁目', yomi: 'さくらだにみどりちょう1' });
  assert.deepEqual(parseTownH3('上飯野新町五丁目（かみいいのしんまちごちょうめ）'), { name: '上飯野新町5丁目', yomi: 'かみいいのしんまち5' });
  assert.deepEqual(parseTownH3('有明町（ありあけちょう）1区'), { name: '有明町1区', yomi: 'ありあけちょう1く' });
  assert.deepEqual(parseTownH3('大泉（おおいずみ）1区南部（なんぶ）'), { name: '大泉1区南部', yomi: 'おおいずみ1なんぶ' });
  assert.deepEqual(parseTownH3('小見亀谷入会'), { name: '小見亀谷入会', yomi: null });
  assert.deepEqual(parseTownH3('グリーンコア（ぐりーんこあ）大山（おおやま）'), { name: 'グリーンコア大山', yomi: 'ぐりーんこあおおやま' });
  assert.deepEqual(parseTownH3('カーボン2区'), { name: 'カーボン2区', yomi: 'かーぼん2く' });
});

test('parseTownH3: カタカナの語は読みに入り、表記のカナは入れない', () => {
  // 括弧の読みが後ろの漢字だけを指す場合、カタカナの語は自分が読みになる
  assert.deepEqual(parseTownH3('婦中町（ふちゅうまち）パークタウン西本郷（にしほんごう）'),
    { name: '婦中町パークタウン西本郷', yomi: 'ふちゅうまちぱーくたうんにしほんごう' });
  // 秋ヶ島の ヶ は漢字表記の一部で、読みは括弧側にある
  assert.deepEqual(parseTownH3('秋ヶ島（あきがしま）'), { name: '秋ヶ島', yomi: 'あきがしま' });
});

test('buildAreas: 小字の固有 ID・qualifier の note・小書き仮名の読み', () => {
  const towns = [
    { h3: '高内（たかうち）', districts: [{ num: 30, qualifier: '1区' }, { num: 28, qualifier: '2区' }] },
    { h3: '高内（たかうち）1区', districts: [{ num: 30 }] },
    { h3: '昭和新町（しょうわしんまち）', districts: [{ num: 1 }] },
    { h3: '日方江（ひかたえ）第1区', districts: [{ num: 2 }] },
  ];
  const abrKoaza = [
    { name: '高内1区', kana: 'たかうち1く', lg: '162019', id: '0001001' },
    { name: '日方江第１区', kana: 'ひかたえだい１く', lg: '162019', id: '0001002' },
  ];
  const abrTowns = [
    { oaza: '昭和新町', kana: 'しようわしんまち', lg: '162019', id: '0002001' },
  ];
  const { byDistrict, diag } = buildAreas(towns, abrTowns, abrKoaza);
  // 複数地区の町には索引の限定文言が note に入る
  assert.equal(byDistrict.get(30).find((a) => a.name === '高内').note, '1区');
  assert.equal(byDistrict.get(28).find((a) => a.name === '高内').note, '2区');
  // 区分割は親町でなく小字の固有 ID が付く
  assert.equal(byDistrict.get(30).find((a) => a.name === '高内1区').machiaza_id, '162019-0001001');
  // 全角数字の小字名も NFKC で揃えて当たる
  assert.equal(byDistrict.get(2).find((a) => a.name === '日方江第1区').machiaza_id, '162019-0001002');
  // 小書き仮名の大小だけの違いは索引の読みを採る
  assert.equal(byDistrict.get(1).find((a) => a.name === '昭和新町').yomi, 'しょうわしんまち');
  assert.equal(diag.smallKanaFixed, 1);
});
