// Cloudflare なしで手元で動かす。先に npm run build:ics で ics/ を作っておく。
// 使い方: node mcp/local.mjs [ポート]
import http from 'node:http';
import { handleRequest } from './app.mjs';
import { SITE, readIcs } from './read-ics.mjs';

const port = Number(process.argv[2] ?? 8788);
http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method, headers: req.headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
  });
  const response = await handleRequest(request, { read: readIcs, now: Date.now, site: SITE });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/api`));
