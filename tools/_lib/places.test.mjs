// 町名の索引の回帰テスト。ケースは収録済み自治体の実表記から採る。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlaces, normalizePlace, parseAreaName, placeStatus, searchPlaces } from './places.mjs';

const course = (slug, areas, name = '') => ({ slug, course: slug, name, areas: areas.map((a) => (Array.isArray(a) ? a : [a, '', ''])) });
const find = (places, q) => {
  const r = searchPlaces(places, q);
  return [placeStatus(r), [...new Set(r.hits.map((a) => a.slug))]];
};

test('normalizePlace: 書き方の揺れをそろえる', () => {
  for (const [a, b] of [
    ['旭ケ丘', '旭ヶ丘'], ['松が丘', '松ヶ丘'], ['青葉台１丁目', '青葉台一丁目'], ['小手指町一・二丁目', '小手指町1・2丁目'],
    ['大字大林', '大林'], ['日ノ出', '日の出'], ['スミレ町', 'すみれ町'], ['北沢1〜5丁目', '北沢1～5丁目'], ['淵野辺', '渕野辺'],
  ]) assert.equal(normalizePlace(a), normalizePlace(b), `${a} / ${b}`);
  assert.equal(normalizePlace('西新宿二十一丁目'), '西新宿21丁目');
  assert.equal(normalizePlace('三番町'), '三番町'); // 丁目でない漢数字は変えない
});

test('parseAreaName: 丁目・一部・番地', () => {
  assert.deepEqual(parseAreaName('北烏山2・4〜9丁目'), { stem: '北烏山', chome: [2, 4, 5, 6, 7, 8, 9], partial: false }); // 世田谷
  assert.deepEqual(parseAreaName('こま武蔵台（1〜3丁目）'), { stem: 'こま武蔵台', chome: [1, 2, 3], partial: false }); // 日高
  assert.deepEqual(parseAreaName('大浦1～2'), { stem: '大浦', chome: [1, 2], partial: false }); // 宇和島
  assert.deepEqual(parseAreaName('レイクタウン8丁目（JR武蔵野線の南側）'), { stem: 'れいくたうん', chome: [8], partial: true }); // 越谷
  assert.deepEqual(parseAreaName('上郷町1〜199の一部'), { stem: '上郷町', chome: null, partial: true }); // 横浜 (番地)
  assert.deepEqual(parseAreaName('岡津町1500〜3200番地台'), { stem: '岡津町', chome: null, partial: true }); // 横浜
  assert.throws(() => parseAreaName('北沢5〜1丁目'), /丁目の範囲/);
});

test('searchPlaces: 1 コースに決まるとき', () => {
  const p = buildPlaces([course('1', [['石瀬', 'いしぜ', ''], '能町南1丁目']), course('2', ['能町南2丁目'])]);
  assert.deepEqual(find(p, '石瀬'), ['ok', ['1']]);
  assert.deepEqual(find(p, 'いしぜ'), ['ok', ['1']]);
  assert.deepEqual(find(p, '能町南二丁目'), ['ok', ['2']]);
  assert.deepEqual(find(p, '能町南'), ['split', ['1', '2']]);
  assert.deepEqual(find(p, '能町南9丁目'), ['near', ['1', '2']]); // 一覧に無い丁目は決めない
  assert.deepEqual(find(p, '西町'), ['none', []]);
});

test('searchPlaces: 分かれている町は決めない', () => {
  const p = buildPlaces([
    course('1', ['大字大林（東武線の西側）', '五福1区', '泊一区']), course('2', ['大字大林（東武線の東側）', '五福2区']),
    course('3', [['橋本3丁目', '', '橋本3・6丁目の一部は夜に集める']]),
  ]);
  assert.deepEqual(find(p, '大林'), ['split', ['1', '2']]);
  assert.deepEqual(find(p, '大字大林（東武線の東側）'), ['confirm', ['2']]); // 候補の名前をそのまま選んだとき
  assert.deepEqual(find(p, '五福'), ['split', ['1', '2']]);
  assert.deepEqual(find(p, '五福2区'), ['ok', ['2']]);
  assert.deepEqual(find(p, '泊'), ['near', ['1']]);
  assert.deepEqual(find(p, '橋本3丁目'), ['confirm', ['3']]);
  const hino = buildPlaces([course('1', ['日野4丁目']), course('2', ['日野3・4丁目'])]); // 横浜
  assert.deepEqual(find(hino, '日野4丁目'), ['split', ['1', '2']]);
});

test('searchPlaces: 政令指定都市の区', () => {
  const p = buildPlaces([course('naka4', ['末広町']), course('aoba6', ['青葉台1・2丁目'])],
    [{ ward: '鶴見区', roma: 'tsurumi' }, { ward: '中区', roma: 'naka' }, { ward: '青葉区', roma: 'aoba' }]);
  assert.deepEqual(find(p, '中区末広町'), ['ok', ['naka4']]);
  assert.deepEqual(find(p, '鶴見区末広町'), ['near', ['naka4']]); // 同じ名前の町が別の区にある
  assert.deepEqual(find(p, '青葉区青葉台1丁目'), ['ok', ['aoba6']]);
  const sendai = buildPlaces([course('a', [['六丁目字', '', '若林区']])], [{ ward: '若林区', roma: 'wakabayashi' }]);
  assert.deepEqual(find(sendai, '若林区六丁目字'), ['ok', ['a']]); // 数で始まる町名
});

test('searchPlaces: コースの名前で引く', () => {
  const p = buildPlaces([course('a', ['A地区'], 'A地区'), course('b', ['B地区'], 'B地区')]);
  assert.deepEqual(find(p, 'Ａ地区'), ['ok', ['a']]);
});
