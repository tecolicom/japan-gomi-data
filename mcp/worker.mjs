// Cloudflare Workers とのつなぎ目。配信中の ics/ を読み、Cache API に置く。判断は app.mjs と gomi.mjs がする。
import { handleRequest } from './app.mjs';

const TTL = 3600; // 秒。データの更新は、公開からこの時間だけ遅れて届く
const MISSING_TTL = 300;
const SCHEMA_VERSION = 1; // ics/ のファイルの形が変わったら上げる (前の形のキャッシュを読まないため)

// Cache API は拠点ごとなので、拠点の数だけ GitHub Pages へ読みに行く
const reader = (base) => async (path) => {
  const key = `https://cache.invalid/v${SCHEMA_VERSION}/${path}`;
  const cached = await caches.default.match(key);
  if (cached) return cached.json();
  const response = await fetch(base + path);
  if (!response.ok && response.status !== 404) throw new Error(`ics: ${response.status}`);
  const body = response.ok ? await response.text() : 'null';
  await caches.default.put(key, new Response(body, { headers: { 'cache-control': `max-age=${response.ok ? TTL : MISSING_TTL}` } }));
  return JSON.parse(body);
};

export default {
  fetch: (request, env) => handleRequest(request, {
    read: reader(`${env.SITE_URL}ics/`), now: Date.now, site: { title: env.TITLE, yomi: env.YOMI, url: env.SITE_URL, credit: env.CREDIT },
  }),
};
