// Cloudflare Workers とのつなぎ目。判断は app.mjs がする。
import { handleRequest } from './app.mjs';

export default {
  fetch: (request, env) => handleRequest(request, {
    fetch: (...args) => fetch(...args),
    // 送る人の IP アドレスは、連投を数えるためだけに使う。記録も Discord への送信もしない
    allowSender: async (key) => (await env.PER_SENDER.limit({ key })).success,
    allowAll: async () => (await env.EVERYONE.limit({ key: 'all' })).success,
    config: {
      origin: env.PAGE_ORIGIN, hostname: new URL(env.PAGE_ORIGIN).hostname, forum: env.FORUM,
      webhook: env.DISCORD_WEBHOOK_URL, turnstileSecret: env.TURNSTILE_SECRET,
    },
  }),
};
