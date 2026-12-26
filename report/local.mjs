// 手元で試す: node report/local.mjs → http://127.0.0.1:8790/report.html
// Discord にも Cloudflare にも送らない。Discord に載る形は http://127.0.0.1:8790/discord で見る。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { handleRequest } from './app.mjs';

const PORT = Number(process.env.PORT ?? 8790);
const origin = `http://127.0.0.1:${PORT}`;
const posts = [];
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

// 外への通信の代わり
const fakeFetch = async (url, options) => {
  if (url.startsWith('https://challenges.cloudflare.com/')) return Response.json({ success: options.body.get('response') === 'local', hostname: '127.0.0.1' });
  posts.unshift(JSON.parse(options.body));
  return Response.json({ id: '0' });
};
const recent = [];
const allowSender = async () => {
  while (recent[0] < Date.now() - 60000) recent.shift();
  return recent.length < 3 && recent.push(Date.now()) > 0;
};

const page = async () => (await readFile(new URL('../report.html', import.meta.url), 'utf8'))
  .replace(/(<form [^>]*action=")[^"]*/, `$1${origin}/send`) // 本番の住所が入っていても、手元へ送る
  .replace(/<script src="https:\/\/challenges[^>]*><\/script>/, '')
  .replace(/<div class="cf-turnstile"[^>]*><\/div>/, '<input type="hidden" name="cf-turnstile-response" value="local">');
const discord = () => `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Discord に載る形の見本</title>
<style>body{margin:0;padding:16px;background:#313338;color:#dbdee1;font:16px/1.5 sans-serif}h2{font-size:17px;color:#f2f3f5;margin:20px 0 4px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#2b2d31;border:1px solid #1e1f22;border-radius:4px;padding:8px;margin:4px 0}.s{color:#949ba4;font-size:13px}</style>
<p class="s">手元の見本です。本物の Discord ではありません。</p>${posts.map((p) => `<h2>${esc(p.thread_name ?? '')}</h2><b>${esc(p.username)}</b><pre>${esc(p.content.match(/```\n([^]*)\n```/)[1])}</pre>${esc(p.content.split('\n```\n')[1])}`).join('') || '<p>まだ届いていません。</p>'}</html>`;

createServer(async (req, res) => {
  const path = new URL(req.url, origin).pathname;
  if (path === '/send') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(origin + path, { method: req.method, headers: req.headers, ...(req.method === 'POST' && { body: Buffer.concat(chunks) }) });
    const r = await handleRequest(request, { fetch: fakeFetch, allowSender, allowAll: async () => true, config: { origin, hostname: '127.0.0.1', webhook: 'https://discord.invalid/', turnstileSecret: '', forum: true } });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  const html = path === '/report.html' ? await page() : path === '/discord' ? discord() : null;
  res.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  return res.end(html ?? 'ありません');
}).listen(PORT, '127.0.0.1', () => console.log(`${origin}/report.html`));
