// 動いている窓口に外から聞いて、答えるかを確かめる。部品の導入は要らない。
//   node mcp/smoke.mjs https://gomi.tecoli.com
const base = process.argv[2]?.replace(/\/$/, '');
if (!base) { console.error('使い方: node mcp/smoke.mjs <窓口の住所>'); process.exit(1); }

const MODERN = '2026-07-28';
const mcp = async (method, params = {}, modern = false) => {
  const meta = { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN, 'io.modelcontextprotocol/clientCapabilities': {} } };
  const res = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
      ...(modern ? { 'mcp-protocol-version': MODERN, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}) } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, ...(modern ? meta : {}) } }),
  });
  const { result, error } = await res.json();
  if (!result) throw new Error(`${res.status} ${error?.message}`);
  return result;
};
const ask = async (modern) => {
  const call = async (name, args) => JSON.parse((await mcp('tools/call', { name, arguments: args }, modern)).content[0].text);
  const { id } = await call('find_place', { city: '飯能市', area: '南町' });
  return (await call('get_schedule', { id })).say;
};
const get = async (path, init) => {
  const res = await fetch(base + path, init);
  if (!res.ok) throw new Error(`${res.status}`);
  return (await res.text()).trim();
};
const checks = {
  '使い方の案内': async () => (await get('/api')).split('\n')[0],
  '普通の URL': async () => {
    const { id } = JSON.parse(await get(`/api/v1/find?${new URLSearchParams({ city: '飯能市', area: '南町' })}`));
    return get(`/api/v1/day?id=${id}&format=text`);
  },
  'MCP (前の手順)': async () => { await mcp('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } }); return ask(false); },
  'MCP (2026-07-28 版)': async () => { await mcp('server/discover', {}, true); return ask(true); },
  '人が開いたときの転送': async () => {
    const res = await fetch(`${base}/`, { redirect: 'manual' });
    if (res.status !== 302) throw new Error(`${res.status}`);
    return res.headers.get('location');
  },
};
let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try { console.log(`✓ ${name}: ${await check()}`); } catch (e) { failed++; console.error(`✗ ${name}: ${e.cause?.code ?? e.message}`); }
}
process.exit(failed ? 1 : 0);
