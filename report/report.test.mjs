import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleRequest, clean, personalInfo, senderKey, toDiscord } from './app.mjs';

const origin = 'https://example.github.io';
const good = { city: '見本県見本市', area: '東一丁目', message: '12月30日も、燃やすごみの収集があります。', source: 'https://www.example.jp/uploaded/attachment/0312-34-5678.pdf', 'cf-turnstile-response': 'ok' };

async function send(fields = good, { headers = {}, method = 'POST', allowed = true, room = true, discord = 200, verify = { success: true, hostname: 'example.github.io' } } = {}) {
  const calls = [];
  let counted = 0;
  const response = await handleRequest(new Request('https://report.example/', {
    method, headers: { origin, 'cf-connecting-ip': '192.0.2.1', ...headers }, ...(method === 'POST' && { body: new URLSearchParams(fields) }),
  }), {
    allowSender: async () => allowed,
    allowAll: async () => { counted += 1; return room; },
    fetch: async (url, options) => {
      calls.push({ url, body: options.body });
      if (url.includes('siteverify')) return Response.json(verify);
      if (discord === 'down') throw new TypeError('network');
      return new Response('{}', { status: discord });
    },
    config: { origin, hostname: 'example.github.io', webhook: 'https://discord.example/hook', turnstileSecret: 's', forum: true },
  });
  const posted = calls.filter((c) => c.url.startsWith('https://discord.example'));
  return { status: response.status, headers: response.headers, body: await response.json(), counted, posted, post: posted[0] && JSON.parse(posted[0].body) };
}

test('届いた文が、番号と一緒に Discord へ 1 件だけ渡る', async () => {
  const { status, body, posted, post, headers } = await send();
  assert.equal(status, 200);
  assert.equal(posted.length, 1);
  assert.match(body.number, /^[A-Z0-9]{6}$/);
  for (const text of [good.city, good.area, good.message, good.source, body.number]) assert.ok(post.content.includes(text));
  assert.equal(post.thread_name, '見本県見本市 東一丁目');
  assert.equal(headers.get('access-control-allow-origin'), origin);
});

test('メンションはだれにも届かず、枠も閉じられない', async () => {
  const { post } = await send({ ...good, message: '@everyone <@&1> ```\n@here [公式](https://bad.example)' });
  assert.deepEqual(post.allowed_mentions, { parse: [] });
  assert.equal(post.flags, 4);
  assert.equal(post.content.match(/```/g).length, 2);
});

test('断るときは、Discord へ何も渡さない', async () => {
  for (const [fields, options, status] of [
    [good, { headers: { origin: 'https://other.example' } }, 403],
    [good, { method: 'GET' }, 405],
    [good, { allowed: false }, 429],
    [good, { room: false }, 429],
    [good, { verify: { success: false } }, 403],
    [good, { verify: { success: true, hostname: 'other.example' } }, 403],
    [{ ...good, city: ' \u200b ' }, {}, 400],
    [{ ...good, message: '' }, {}, 400],
    [{ ...good, message: 'あ'.repeat(1001) }, {}, 400],
    [{ ...good, message: 'あ'.repeat(9000) }, {}, 413],
    [{ ...good, message: '電話は 090-1234-5678 です' }, {}, 400],
    [{ ...good, area: 'taro@example.jp' }, {}, 400],
  ]) {
    const r = await send(fields, options);
    assert.equal(r.status, status, JSON.stringify([fields.message?.slice(0, 20), options]));
    assert.equal(r.posted.length, 0);
    assert.ok(r.body.error);
  }
});

test('Discord が受け取れないときは、送れたことにしない', async () => {
  for (const [discord, status] of [[404, 502], [429, 503], ['down', 502]]) {
    const r = await send(good, { discord });
    assert.equal(r.status, status);
    assert.equal(r.body.number, undefined);
    // 返事が来ないまま切れたときは、載っているかもしれないので番号を伝える
    assert.equal(/番号は [A-Z0-9]{6} です/.test(r.body.error), discord === 'down');
  }
});

test('人の確認が済まない送信は、全体の枠を使わない', async () => {
  assert.equal((await send(good, { verify: { success: false } })).counted, 0);
  assert.equal((await send()).counted, 1);
});

test('IPv6 は前半でまとめて数える', () => {
  assert.equal(senderKey('192.0.2.1'), '192.0.2.1');
  assert.equal(senderKey('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2');
  assert.equal(senderKey('2001:db8:1:2::9'), senderKey('2001:db8:1:2:3:4:5:6'));
  assert.equal(senderKey('2001:db8::1'), '2001:db8:0:0');
});

test('電話番号とメールアドレスらしいものだけを止める', () => {
  for (const s of ['０４２−９７３−２１１１', '(042) 973-2111', '09012345678', '0429732111', '+81-90-1234-5678', '090.1234.5678', '090・1234・5678',
    'https://example.jp/gomi.htmlに載っています。電話は090-1234-5678です', 'a.b@example.co.jp']) assert.ok(personalInfo(s), s);
  for (const s of ['2026-12-30', '12/30 と 1/4', '令和8年度 第2・第4水曜', 'https://example.jp/03-1234-5678.html', '1-2-3丁目', '04-07-2027', '01-04 2027', '区域コード 01-02-003', '03-04 1200円', '午前8時30分']) assert.equal(personalInfo(s), null, s);
});

test('一番長い文でも、Discord の 2000 字に収まる', () => {
  const values = { city: 'あ'.repeat(40), area: 'あ'.repeat(60), message: 'あ'.repeat(1000), source: 'a'.repeat(300) };
  const post = toDiscord(values, 'ABCDEF', true);
  assert.ok(post.content.length <= 2000);
  assert.ok(post.thread_name.length <= 100);
  assert.equal(clean('a\u202eb\u0000c\r\nd'), 'abc\nd');
  assert.equal(clean('第1\t3水曜'), '第1 3水曜');
  assert.equal(toDiscord(values, 'ABCDEF', false).thread_name, undefined);
});

test('ページの欄と長さが、受け口と同じ', () => {
  const html = readFileSync(new URL('../report.html', import.meta.url), 'utf8');
  const limits = Object.fromEntries([...html.matchAll(/name="(\w+)"[^>]*maxlength="(\d+)"/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(limits, { city: 40, area: 60, message: 1000, source: 300 });
});

test('送る欄は、受け口の住所とサイトキーがそろうまで出ない', () => {
  const html = readFileSync(new URL('../report.html', import.meta.url), 'utf8');
  const [, action] = html.match(/<form [^>]*action="([^"]*)"/), [, key] = html.match(/data-sitekey="([^"]*)"/);
  assert.equal(Boolean(action), Boolean(key), '2 つは一緒に入れる');
  if (action) assert.match(action, /^https:/);
  assert.match(html, /<form [^>]*hidden>/);
  assert.match(html, /<section class="form" id="preparing">/);
});
