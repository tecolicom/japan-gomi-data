import test from 'node:test';
import assert from 'node:assert/strict';
import { courseNo } from './course-no.mjs';

const no = (course, name, others = []) => courseNo(course, name, [name, ...others]);
test('番号は名前の前に出す', () => {
  assert.equal(no('1', '出町地区 一番町'), '1');
  assert.equal(no('A-1', '原市場・名栗'), 'A-1');
  assert.equal(no('1', '燃やすごみ 月・木 / 資源物 第1・3火'), '1');
  assert.equal(no('1', '10区・11区・12区'), '1');
});
test('番号が名前に入っていれば出さない', () => {
  for (const [c, n] of [['1', '対象地区1'], ['A', 'Ａ地区'], ['1-A', 'パターン1-A'], ['26', 'No.26']]) assert.equal(no(c, n), '');
});
test('収録のときに付けた記号は出さない', () => {
  for (const [c, n] of [['kurabuchi-mo-th-we1', '倉渕地域'], ['e1', '東1'], ['a', 'A地区'], ['095664', '大沢3丁目']]) assert.equal(no(c, n), '');
});
test('同じ名前のコースがあれば、記号でも出す', () => assert.equal(no('funao-2', '船穂町船穂', ['船穂町船穂']), 'funao-2'));
test('名前が無ければ出さない (見出しは「コース 1」)', () => assert.equal(no('1', ''), ''));
