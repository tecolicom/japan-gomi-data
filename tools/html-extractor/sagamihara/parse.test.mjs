import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDays, parseTown, parseWardText, parseNightText } from './parse.mjs';

test('parseDays', () => {
  assert.deepEqual(parseDays('水曜日', 1), ['WE']);
  assert.deepEqual(parseDays('月曜日・木曜日', 2), ['MO', 'TH']);
  assert.throws(() => parseDays('月・木', 2));
  assert.throws(() => parseDays('月曜日', 2));
  assert.throws(() => parseDays('第2水曜日', 1));
});

test('parseTown', () => {
  assert.deepEqual(parseTown('淵野辺1～4丁目【注1】'),
    { label: '淵野辺1～4丁目', base: '淵野辺', qualifier: null, wardOnly: null, chomes: [1, 2, 3, 4], marks: ['注1'] });
  assert.deepEqual(parseTown('淵野辺本町1・2丁目').chomes, [1, 2]);
  assert.deepEqual(parseTown('橋本 【注1】'),
    { label: '橋本', base: '橋本', qualifier: null, wardOnly: null, chomes: [], marks: ['注1'] });
  const t = parseTown('太井（金丸、根本以外）');
  assert.equal(t.base, '太井'); assert.equal(t.qualifier, '金丸、根本以外');
  const w = parseTown('下九沢（緑区のみ）');
  assert.equal(w.base, '下九沢'); assert.equal(w.wardOnly, '緑区'); assert.equal(w.qualifier, null);
  assert.throws(() => parseTown('橋本【注】'));
  assert.throws(() => parseTown('上鶴間1番地'));
});

const WARD = `# 出典: https://example.invalid/x.html
# 列: 町名・大字 | 資源 | プラスチック | ペットボトル・有害ごみ | 燃やすしかないごみ（一般ごみ） | 所管事業所
## 「あ」から始まる地区
相原 | 水曜日 | 火曜日 | 金曜日 | 月曜日・木曜日 | 橋本台環境事業所
## 「は」から始まる地区
橋本【注1】 | 火曜日 | 金曜日 | 水曜日 | 月曜日・木曜日 | 橋本台環境事業所

## 注記
【注1】夜間の説明
`;

test('parseWardText', () => {
  const { url, rows, notes } = parseWardText(WARD);
  assert.equal(url, 'https://example.invalid/x.html');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1].marks, ['注1']);
  assert.equal(notes.注1, '夜間の説明');
  assert.throws(() => parseWardText(WARD.replace('橋本台環境事業所\n## 「は」', '橋本台\n## 「は」')));
  assert.throws(() => parseWardText(WARD.replace('【注1】夜間の説明\n', '')));
  assert.throws(() => parseWardText(WARD.replace(' | 金曜日 | 月曜日・木曜日 | 橋本台環境事業所\n##', ' | 金曜日 | 月曜日 | 橋本台環境事業所\n##')));
});

test('parseNightText', () => {
  const n = parseNightText('# x\n小田急相模原駅南口地区 | 松が枝町の一部、相南4丁目の一部 | 月曜日・木曜日 | 金曜日 | 水曜日 | 火曜日\n');
  assert.deepEqual(n[0].parts, [{ base: '松が枝町', chomes: [], text: '松が枝町の一部' }, { base: '相南', chomes: [4], text: '相南4丁目の一部' }]);
  assert.throws(() => parseNightText('# x\nA | 松が枝町 | 月曜日・木曜日 | 金曜日 | 水曜日 | 火曜日\n'));
});
