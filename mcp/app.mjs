// 窓口の入り口。同じ答えを、MCP と普通の URL の両方で返す。
//   POST /mcp                              MCP (Streamable HTTP、状態を持たない、ログイン不要、読むだけ)
//   GET  /api/v1/find?city=&area=          町名 → 地区の id
//   GET  /api/v1/day?id=&date=&days=       その日のごみ
//   どちらも &format=text で、読み上げ用の文だけを返す
//   GET  /api                              使い方
//   それ以外を人が開いたら、カレンダーのページへ転送する
// 問い合わせの中身 (町名) はどこにも記録しない。console.log を足すときも、入力を出さないこと。
import { InputError, findPlace, getSchedule } from './gomi.mjs';

const MAX_BODY = 10_000;
const MAX_TEXT = 60;
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  {
    name: 'find_place',
    title: 'ごみ収集の地区を探す',
    annotations: READ_ONLY,
    description: '日本の市区町村名と町名から、ごみ収集の地区を探す。最初に 1 回だけ使い、返ってきた id を覚えておく。'
      + 'status が ok 以外のときは、say を利用者に伝えて candidates から選んでもらう。推測で選ばない。'
      + '送るのは町名・丁目まで。番地や氏名は送らない。',
    inputSchema: {
      type: 'object',
      required: ['city'],
      additionalProperties: false,
      properties: {
        city: { type: 'string', maxLength: MAX_TEXT, description: '市区町村名。例: 高岡市' },
        area: { type: 'string', maxLength: MAX_TEXT, description: '町名・丁目、または地区の名前。読みがなでもよい。例: 石瀬、青葉台1丁目' },
      },
    },
  },
  {
    name: 'get_schedule',
    title: 'その日のごみを調べる',
    annotations: READ_ONLY,
    description: '地区の id と日付から、その日に収集するごみを答える。今日・明日は日本時間でこちらが決めるので、日付を計算せずに today / tomorrow を渡す。'
      + 'say はそのまま読み上げられる文。次の収集日は next に入る。'
      + 'status が unknown と out_of_range のときは「収集なし」ではないので、そう言い換えない。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', maxLength: 80, description: 'find_place が返した id。例: takaoka/1' },
        date: { type: 'string', maxLength: 10, description: 'today (省略時)、tomorrow、または YYYY-MM-DD' },
        days: { type: 'integer', minimum: 1, maximum: 14, description: '何日分を答えるか。省略時は 1' },
      },
    },
  },
];
const INSTRUCTIONS = 'まず find_place で地区を 1 回だけ決めて id を覚え、そのあとは get_schedule だけを使う。答えるときは say をそのまま使ってよい。';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const reply = (body, status, headers) => new Response(body, { status, headers: { ...CORS, ...headers } });
const json = (value, status = 200) => reply(JSON.stringify(value), status, { 'content-type': 'application/json; charset=utf-8' });

async function callTool(name, args, { read, now }) {
  if (name === 'find_place') {
    const { city, area = '' } = args;
    if (typeof city !== 'string' || !city.trim() || typeof area !== 'string') throw new InputError('city (市区町村名) を指定してください');
    if (city.length > MAX_TEXT || area.length > MAX_TEXT) throw new InputError(`city と area は ${MAX_TEXT} 字までです`);
    return findPlace(read, { city, area });
  }
  return getSchedule(read, args, now());
}

// MCP の手順は 2 通りあり、両方に答える。どちらも状態を持たない。
//   前の手順 (2025-11-25 版まで): initialize から始まる
//   今の手順 (2026-07-28 版): 挨拶がなく、毎回の _meta に版を書いてくる
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const MODERN = '2026-07-28';
const META = 'io.modelcontextprotocol/';
const TOOLS_TTL = 3600_000; // ミリ秒。道具の一覧を、相手が覚えておいてよい時間
const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const serverInfo = ({ site }) => ({ name: 'japan-gomi', title: `${site.title} (日本のごみ収集日)`, version: '0.1.0' });

// どちらの手順でも同じもの。知らない method は null
async function handleTools({ id, method, params }, deps) {
  if (method === 'tools/list') return { result: { tools: TOOLS } };
  if (method !== 'tools/call') return null;
  if (!TOOLS.some((t) => t.name === params?.name)) return rpcError(id, -32602, 'Unknown tool');
  const text = (value, isError) => ({ result: { content: [{ type: 'text', text: value }], ...(isError ? { isError } : {}) } });
  try {
    return text(JSON.stringify(await callTool(params.name, params.arguments ?? {}, deps)));
  } catch (e) {
    return text(e instanceof InputError ? e.message : 'いま日程表を読めません。時間をおいてください。', true);
  }
}

async function handleLegacy(message, deps) {
  const { id, method, params } = message;
  const answer = method === 'ping' ? { result: {} }
    : method === 'initialize' ? { result: {
      protocolVersion: LEGACY.includes(params?.protocolVersion) ? params.protocolVersion : LEGACY[0],
      capabilities: { tools: {} }, serverInfo: serverInfo(deps), instructions: INSTRUCTIONS,
    } }
      : await handleTools(message, deps);
  return json(answer ? { jsonrpc: '2.0', id, ...answer } : rpcError(id, -32601, 'Method not found'));
}

// ヘッダーと本文が食い違う頼みは、仕様の決まりで断る (途中の機器はヘッダーだけを見るため)
const decodeHeader = (value) => {
  const encoded = value?.match(/^=\?base64\?(.*)\?=$/)?.[1];
  if (encoded === undefined) return value;
  try { return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))); } catch { return null; }
};
async function handleModern(message, headers, deps) {
  const { id, method, params } = message;
  const meta = params?._meta ?? {};
  const version = meta[`${META}protocolVersion`];
  const pairs = [['MCP-Protocol-Version', version], ['Mcp-Method', method], ...(method === 'tools/call' ? [['Mcp-Name', params?.name]] : [])];
  for (const [name, want] of pairs) {
    if (decodeHeader(headers.get(name)) !== want) return json(rpcError(id, -32020, `Header mismatch: ${name}`), 400);
  }
  if (version !== MODERN) return json(rpcError(id, -32022, 'Unsupported protocol version', { supported: [MODERN, ...LEGACY], requested: version }), 400);
  if (typeof meta[`${META}clientCapabilities`] !== 'object') return json(rpcError(id, -32602, 'Missing clientCapabilities in _meta'), 400);
  const answer = method === 'server/discover'
    ? { result: { supportedVersions: [MODERN], capabilities: { tools: {} }, instructions: INSTRUCTIONS } }
    : await handleTools(message, deps);
  if (!answer) return json(rpcError(id, -32601, 'Method not found'), 404);
  if (answer.error) return json(answer);
  return json({ jsonrpc: '2.0', id, result: {
    resultType: 'complete', ...answer.result, _meta: { [`${META}serverInfo`]: serverInfo(deps) },
    ...(method === 'tools/call' ? {} : { ttlMs: TOOLS_TTL, cacheScope: 'public' }),
  } });
}

async function handleMcp(request, deps) {
  if (request.method !== 'POST') return reply(null, 405, { allow: 'POST' });
  if (Number(request.headers.get('content-length')) > MAX_BODY) return json(rpcError(null, -32600, 'Request too large'), 413);
  const body = await request.text();
  if (body.length > MAX_BODY) return json(rpcError(null, -32600, 'Request too large'), 413);
  let message;
  try { message = JSON.parse(body); } catch { return json(rpcError(null, -32700, 'Parse error'), 400); }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') return json(rpcError(null, -32600, 'Invalid Request'), 400);
  if (message.id === undefined) return reply(null, 202); // 通知には返事をしない
  const modern = message.params?._meta?.[`${META}protocolVersion`] !== undefined || request.headers.get('mcp-protocol-version') === MODERN;
  return modern ? handleModern(message, request.headers, deps) : handleLegacy(message, deps);
}

async function handleApi(request, name, params, deps) {
  if (request.method !== 'GET') return json({ error: 'GET だけを受け付けます' }, 405);
  const { format, ...args } = Object.fromEntries(params);
  try {
    const answer = await callTool(name, args, deps);
    if (format === 'text') return reply(`${answer.say}\n`, 200, { 'content-type': 'text/plain; charset=utf-8' });
    return json({ ...answer, credit: deps.site.credit });
  } catch (e) {
    return e instanceof InputError ? json({ error: e.message }, 400) : json({ error: 'いま日程表を読めません。時間をおいてください。' }, 502);
  }
}

const help = ({ title, yomi, url, credit }) => `${title}${yomi ? ` (${yomi})` : ''} — 日本のごみ収集日を答える窓口です。
MCP: POST /mcp
町名から地区を探す: GET /api/v1/find?city=高岡市&area=石瀬
その日のごみ: GET /api/v1/day?id=takaoka/1&date=today&format=text
カレンダー: ${url}
データ: ${credit}
`;
// deps: { read(path) → JSON か null, now() → ミリ秒, site: { title 窓口の名前, yomi その読み, url カレンダーのページ (/ で終わる), credit データの出典 } }
export async function handleRequest(request, deps) {
  if (request.method === 'OPTIONS') return reply(null, 204);
  const { pathname, search, searchParams } = new URL(request.url);
  switch (pathname) {
    case '/mcp': return handleMcp(request, deps);
    case '/api/v1/find': return handleApi(request, 'find_place', searchParams, deps);
    case '/api/v1/day': return handleApi(request, 'get_schedule', searchParams, deps);
    case '/api': return reply(help(deps.site), 200, { 'content-type': 'text/plain; charset=utf-8' });
  }
  // /.well-known/ は、つなぎに来たエージェントがログインの要否を調べる場所。転送すると誤解されるので「無い」と答える
  if (/^\/(api|mcp|\.well-known)\//.test(pathname) || !['GET', 'HEAD'].includes(request.method)) return json({ error: 'not found' }, 404);
  return reply(null, 302, { location: deps.site.url + pathname.slice(1) + search });
}
