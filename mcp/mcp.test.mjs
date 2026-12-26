// 窓口の回帰テスト。日程と町名は、答え方の決まりを確かめるための小さな作り物。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlaces } from '../tools/_lib/places.mjs';
import { TOOLS, handleRequest } from './app.mjs';
import { answerDay, findPlace, getSchedule, resolveDate, todayInJapan } from './gomi.mjs';

const area = (name, yomi = '', note = '') => [name, yomi, note];
const course = (slug, name, areas) => ({ slug, course: slug, name, areas });
const cal = (extra) => ({
  city: '見本市', course: '1', course_name_ja: '東', period: '2026-04--2027-03', source_url: 'https://example.jp/',
  labels: {
    burnable: { label: '燃やせるごみ' }, paper: { label: '古紙(新聞・段ボール)' }, other: { label: 'その他（不燃）' },
    can: { label: '缶・びん (缶)' }, bottle: { label: '缶・びん (びん)' },
  },
  days: {
    '2026-12-28': ['burnable'], '2026-12-30': ['can', 'bottle', 'burnable'], '2027-01-07': ['burnable', 'paper'], '2027-01-08': ['other'],
  },
  ...extra,
});
const files = {
  'cities.json': { cities: [
    { handle: 'mihon', name: '見本市', yomi: 'みほんし', pref: '東京都', code: '1', official_url: 'https://example.jp/' },
    { handle: 'fuchu-a', name: '府中市', yomi: 'ふちゅうし', pref: '東京都', code: '2', official_url: '' },
    { handle: 'fuchu-b', name: '府中市', yomi: 'ふちゅうし', pref: '広島県', code: '3', official_url: '' },
    { handle: 'chiku', name: '地区町', yomi: 'ちくまち', pref: '埼玉県', code: '4', official_url: '' },
  ] },
  'mihon/places.json': buildPlaces([
    course('1', '東', [area('石瀬', 'いしぜ'), area('大林（線路の西側）'), area('橋本3丁目')]),
    course('2', '西', [area('大林（線路の東側）'), area('旭町（一部）')]),
  ]),
  'mihon/1.json': cal(),
  'chiku/places.json': buildPlaces([course('a', 'A地区', [area('A地区')]), course('b', 'B地区', [area('B地区')])]),
};
const read = async (path) => files[path] ?? null;
const NOON = Date.parse('2026-12-28T03:00:00Z'); // 日本時間 12/28 12:00
const day = (c, date, today = '2026-12-26') => { const { status, say } = answerDay(c, date, today); return [status, say]; };

test('今日は日本時間で決まる', () => {
  assert.equal(todayInJapan(Date.parse('2026-12-26T14:59:59Z')), '2026-12-26');
  assert.equal(todayInJapan(Date.parse('2026-12-26T15:00:00Z')), '2026-12-27');
  assert.equal(resolveDate('tomorrow', Date.parse('2026-12-31T00:00:00Z')), '2027-01-01');
  for (const bad of ['2026-02-30', '12/28', 'きのう']) assert.throws(() => resolveDate(bad, NOON), /date は/);
});

test('収集がある日・無い日', () => {
  assert.deepEqual(day(cal(), '2026-12-28', '2026-12-28'), ['collection', '今日、12月28日月曜日は、燃やせるごみの日です。']);
  assert.deepEqual(day(cal(), '2026-12-27'), ['none', '明日、12月27日日曜日は、日程表では収集がありません。次は、12月28日月曜日、燃やせるごみです。']);
  assert.deepEqual(day(cal({ closed: ['2027-01-01'] }), '2027-01-01'), ['none', '1月1日金曜日は、収集が休みです。次は、1月7日木曜日、燃やせるごみと古紙です。']);
  // 最後の収集日のあとは、次を言わない
  assert.deepEqual(day(cal(), '2027-03-31'), ['none', '3月31日水曜日は、日程表では収集がありません。']);
});

test('確認できていない日・期間の外を「収集なし」と言わない', () => {
  const c = cal({ unknown: [{ from: '2026-12-31', to: '2027-01-03', reason: '市の発表待ち' }] });
  assert.deepEqual(day(c, '2027-01-02'), ['unknown', '1月2日土曜日は、収集があるかどうか確認できていません。見本市の案内を見てください。']);
  assert.match(day(c, '2026-12-29')[1], /次は、12月30日/);
  assert.match(answerDay(c, '2026-12-31', '2026-12-26').say, /確認できていません/);
  assert.match(answerDay(cal({ days: { '2027-01-07': ['burnable'] }, unknown: c.unknown }), '2026-12-29', '2026-12-26').say, /次に確認できている収集は、1月7日/);
  assert.deepEqual(day(cal(), '2027-04-01'), ['out_of_range', '4月1日木曜日の日程は、まだデータがありません。見本市の案内を見てください。']);
  assert.equal(day(cal(), '2026-03-31')[0], 'out_of_range');
  assert.equal(day(cal({ period: '2026-01--2026-12' }), '2027-01-01')[0], 'out_of_range');
  // 新しい版と前の版の両方が入っている日程では、前の版の日付にも答える
  assert.equal(day(cal({ period: '2027-01--2027-03' }), '2026-12-28')[0], 'collection');
});

test('読み上げる品目の名前', () => {
  assert.equal(day(cal(), '2026-12-30')[1], '12月30日水曜日は、缶・びんと燃やせるごみの日です。');
  assert.equal(day(cal(), '2027-01-08')[1], '1月8日金曜日は、その他の不燃の日です。');
  const grouped = cal({ groups: [{ label: '資源ごみ（かん・びん）', members: ['can', 'bottle'] }] });
  assert.equal(day(grouped, '2026-12-30')[1], '12月30日水曜日は、燃やせるごみと資源ごみの日です。');
});

test('地区を探す: 決まるとき、決めないとき', async () => {
  const find = async (city, name) => { const r = await findPlace(read, { city, area: name }); return [r.status, r.id ?? r.candidates.map((c) => c.id ?? c.city)]; };
  assert.deepEqual(await find('見本市', '石瀬'), ['ok', 'mihon/1']);
  assert.deepEqual(await find('東京都見本市石瀬'), ['ok', 'mihon/1']);
  assert.deepEqual(await find('みほん', 'いしぜ'), ['ok', 'mihon/1']);
  assert.deepEqual(await find('見本市', '旭町'), ['confirm', 'mihon/2']);
  assert.deepEqual(await find('見本市', '大林'), ['ambiguous', ['mihon/1', 'mihon/2']]);
  assert.deepEqual(await find('見本市', '橋本5丁目'), ['ambiguous', ['mihon/1']]); // 一覧に無い丁目
  assert.deepEqual(await find('見本市', '西町'), ['area_not_found', ['mihon/1', 'mihon/2']]);
  assert.deepEqual(await find('見本市', ''), ['need_area', []]);
  assert.deepEqual(await find('府中市', '本町'), ['ambiguous', ['東京都府中市', '広島県府中市']]);
  assert.deepEqual(await find('地区町', '中央1丁目'), ['area_not_found', ['chiku/a', 'chiku/b']]);
  assert.deepEqual(await find('京都市', '中京区'), ['city_not_found', []]);
});

test('何日分かをまとめて聞く', async () => {
  const r = await getSchedule(read, { id: 'mihon/1', days: 3 }, NOON);
  assert.equal(r.say, '今日、12月28日月曜日は、燃やせるごみの日です。12月30日水曜日は、缶・びんと燃やせるごみの日です。');
  assert.deepEqual(r.days.map((d) => d.status), ['collection', 'none', 'collection']);
  for (const bad of [{ id: 'mihon/9' }, { id: 'mihon/places' }, { id: '../x' }, {}]) await assert.rejects(getSchedule(read, bad, NOON), /id の日程はありません/);
  await assert.rejects(getSchedule(read, { id: 'mihon/1', days: 99 }, NOON), /days は/);
});

const site = { title: '見本の窓口', yomi: 'みほんのまどぐち', url: 'https://pages.example/data/', credit: '見本のデータ' };
const send = (path, init) => handleRequest(new Request(`https://gomi.example${path}`, init), { read, now: () => NOON, site });
const rpc = async (method, params, { id } = { id: 1 }) => {
  const res = await send('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
  return [res.status, res.status === 202 ? null : await res.json()];
};

test('MCP', async () => {
  const [, init] = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.title, '見本の窓口 (日本のごみ収集日)');
  assert.equal((await rpc('initialize', { protocolVersion: '1999-01-01' }))[1].result.protocolVersion, '2025-11-25');
  assert.deepEqual(await rpc('notifications/initialized', {}, {}), [202, null]);
  assert.deepEqual((await rpc('tools/list'))[1].result.tools.map((t) => t.name), ['find_place', 'get_schedule']);
  assert.ok(TOOLS.every((t) => t.annotations.readOnlyHint));
  const place = JSON.parse((await rpc('tools/call', { name: 'find_place', arguments: { city: '見本市', area: '石瀬' } }))[1].result.content[0].text);
  const answer = JSON.parse((await rpc('tools/call', { name: 'get_schedule', arguments: { id: place.id } }))[1].result.content[0].text);
  assert.equal(answer.say, '今日、12月28日月曜日は、燃やせるごみの日です。');
  assert.equal((await rpc('tools/call', { name: 'get_schedule', arguments: { id: 'x/y' } }))[1].result.isError, true);
  assert.equal((await rpc('tools/call', { name: 'delete_all' }))[1].error.code, -32602);
  assert.equal((await rpc('tools/call', null))[1].error.code, -32602);
  assert.equal((await rpc('resources/list'))[1].error.code, -32601);
  assert.equal((await send('/mcp')).status, 405);
  assert.equal((await send('/mcp', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await send('/mcp', { method: 'POST', body: 'x'.repeat(10_001) })).status, 413);
});

// 2026-07-28 版の手順。挨拶をせず、毎回の _meta とヘッダーで版を伝えてくる
const modern = async (method, params = {}, { version = '2026-07-28', headers = {}, meta = {} } = {}) => {
  const res = await send('/mcp', {
    method: 'POST',
    headers: { 'mcp-protocol-version': version, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 7, method, params: { ...params, _meta: {
      'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': {}, ...meta,
    } } }),
  });
  const { result, error } = await res.json();
  return [res.status, error?.code, result ?? error];
};
test('MCP (2026-07-28 版)', async () => {
  const [, , hello] = await modern('server/discover');
  assert.deepEqual([hello.resultType, hello.supportedVersions, hello.capabilities, hello.cacheScope], ['complete', ['2026-07-28'], { tools: {} }, 'public']);
  assert.equal(hello._meta['io.modelcontextprotocol/serverInfo'].title, '見本の窓口 (日本のごみ収集日)');
  const [, , list] = await modern('tools/list');
  assert.deepEqual([list.resultType, list.tools.length, list.ttlMs > 0], ['complete', 2, true]);
  const call = { name: 'get_schedule', arguments: { id: 'mihon/1' } };
  const [, , answer] = await modern('tools/call', call);
  assert.equal(answer.resultType, 'complete');
  assert.equal(JSON.parse(answer.content[0].text).say, '今日、12月28日月曜日は、燃やせるごみの日です。');
  assert.equal((await modern('tools/call', call, { headers: { 'mcp-name': `=?base64?${btoa('get_schedule')}?=` } }))[0], 200);
  // ヘッダーと本文の食い違い、知らない版、足りない項目、知らない頼み
  for (const headers of [{ 'mcp-name': 'find_place' }, { 'mcp-method': 'tools/list' }, { 'mcp-protocol-version': '2025-11-25' }, { 'mcp-name': '=?base64?*?=' }]) {
    assert.deepEqual((await modern('tools/call', call, { headers })).slice(0, 2), [400, -32020]);
  }
  const [status, code, error] = await modern('tools/list', {}, { version: '2099-01-01' });
  assert.deepEqual([status, code, error.data.supported[0]], [400, -32022, '2026-07-28']);
  assert.deepEqual((await modern('tools/list', {}, { meta: { 'io.modelcontextprotocol/clientCapabilities': undefined } })).slice(0, 2), [400, -32602]);
  assert.deepEqual((await modern('ping')).slice(0, 2), [404, -32601]);
  const bare = await send('/mcp', { method: 'POST', headers: { 'mcp-protocol-version': '2026-07-28' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/call"}' });
  assert.equal(bare.status, 400);
});

test('普通の URL', async () => {
  const find = await send(`/api/v1/find?${new URLSearchParams({ city: '見本市', area: '石瀬' })}`);
  assert.equal(find.headers.get('access-control-allow-origin'), '*');
  const found = await find.json();
  assert.deepEqual([found.id, found.credit], ['mihon/1', '見本のデータ']);
  assert.equal(await (await send('/api/v1/day?id=mihon/1&format=text')).text(), '今日、12月28日月曜日は、燃やせるごみの日です。\n');
  assert.equal((await send('/api/v1/day?id=mihon/1&date=xx')).status, 400);
  assert.equal((await send('/api/v1/find')).status, 400);
  assert.equal((await send(`/api/v1/find?city=${'a'.repeat(61)}`)).status, 400);
  assert.equal((await send('/api/v1/day', { method: 'POST' })).status, 405);
  assert.match(await (await send('/api')).text(), /^見本の窓口 \(みほんのまどぐち\) — 日本のごみ収集日/);
});

test('人が開いたらカレンダーのページへ転送する', async () => {
  const to = async (path, init) => { const r = await send(path, init); return [r.status, r.headers.get('location')]; };
  assert.deepEqual(await to('/'), [302, 'https://pages.example/data/']);
  assert.deepEqual(await to('/calendar.html?a=1'), [302, 'https://pages.example/data/calendar.html?a=1']);
  assert.deepEqual(await to('/', { method: 'HEAD' }), [302, 'https://pages.example/data/']);
  // よその住所へは飛ばさない
  for (const path of ['//evil.example/', '/https://evil.example/', '/%2e%2e/x']) assert.match((await to(path))[1], /^https:\/\/pages\.example\/data\//);
  for (const path of ['/api/v1/nothing', '/api/', '/mcp/', '/.well-known/oauth-protected-resource']) assert.deepEqual(await to(path), [404, null]);
  assert.deepEqual(await to('/', { method: 'POST' }), [404, null]);
});

test('日程を読めないときは、中の事情を出さずに失敗する', async () => {
  const broken = { read: async () => { throw new Error('ics: 503 secret'); }, now: () => NOON };
  const res = await handleRequest(new Request('https://gomi.example/api/v1/day?id=mihon/1'), { ...broken, site });
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /503|secret/);
});
