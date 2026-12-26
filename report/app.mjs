// 知らせ方のページ (report.html) から届いた文を確かめて、公開の Discord へ渡す。
// Cloudflare とのつなぎ目は worker.mjs、手元で試すときは local.mjs。

const FIELDS = [
  // [名前, 見出し, 長さの上限, 必須]。合計は Discord の 1 件の上限 (2000 字) に収まるようにする
  ['city', '市町村', 40, true],
  ['area', '地区', 60, false],
  ['message', '内容', 1000, true],
  ['source', '市や町の資料', 300, false],
];
const MAX_BODY = 20000; // バイト。上の長さの日本語と、確認の印 (最大 2048 字) が入る大きさ
const SUPPRESS_EMBEDS = 4; // Discord の flags。URL の見本を出さない
const OTHER_WAYS = 'お手数ですが、下の「ほかの方法」でお願いします。';

// 見えない文字と、書く向きを変える文字を除く。枠 (```) を閉じられないように、` は全角にする
export const clean = (text) => String(text ?? '').normalize('NFC')
  .replace(/\r\n?/g, '\n')
  .replace(/[\t\u2028\u2029]/g, ' ') // 表から貼った「第1(タブ)3水曜」を、「第13水曜」にしない
  .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, (c) => (c === '\n' ? c : ''))
  .replace(/`/g, '｀')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

// 送るとすぐ公開されるので、電話番号とメールアドレスらしいものがあれば止める。URL の中の数字は見ない。
// 日付 (04-07-2027 など) を止めないように、数字が 10 桁か 11 桁のものだけを電話番号とみなす
export function personalInfo(text) {
  const s = text.replace(/https?:\/\/[!-~]+/g, ' ').normalize('NFKC').replace(/[‐-―−ー~]/g, '-');
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(s)) return 'メールアドレス';
  const phones = s.match(/(?<!\d)(?:\+81[-() ]{0,2}|0)\d{1,4}[-() .・]{0,3}\d{1,4}[-() .・]{0,3}\d{3,4}(?!\d)/g) ?? [];
  return phones.some((m) => /^\d{10,11}$/.test(m.replace(/^\+81[-() ]*0?/, '0').replace(/\D/g, ''))) ? '電話番号' : null;
}

// 番号は、あとで「これを消して」と言えるようにするためのもの。読み違えやすい字は使わない
const newNumber = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => 'ACDEFGHJKLMNPQRTUVWXY3479'[n % 25]).join('');

export function toDiscord(values, number, forum) {
  const lines = FIELDS.filter(([key]) => values[key]).map(([key, label]) => `${label}: ${values[key]}`);
  return {
    username: '登録なしの知らせ',
    content: `\`\`\`\n${lines.join('\n')}\n\`\`\`\n番号 ${number}。登録なしのページから届いたもので、中身はまだ確かめていません。`,
    allowed_mentions: { parse: [] }, // @everyone などを書かれても、だれにも通知しない
    flags: SUPPRESS_EMBEDS,
    // フォーラムのチャンネルでは、1 件ごとにスレッドを作る
    ...(forum && { thread_name: [values.city, values.area].filter(Boolean).join(' ').replace(/\n/g, ' ').slice(0, 100) }),
  };
}

// 送る人ごとの連投の数え方。IPv6 は 1 つの契約でたくさんの住所を持つので、前半 (/64) でまとめる
export function senderKey(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::').map((part) => part.split(':').filter(Boolean));
  const zeros = tail ? Array(8 - head.length - tail.length).fill('0') : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(':');
}

// deps: { fetch, allowSender(ip), allowAll() → 送ってよいか, config: { origin, hostname, webhook, turnstileSecret, forum } }
export async function handleRequest(request, { fetch, allowSender, allowAll, config }) {
  const reply = (status, body) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': config.origin, vary: 'origin' },
  });
  if (request.method !== 'POST') return reply(405, { error: 'POST だけを受け付けます。' });
  if (request.headers.get('origin') !== config.origin) return reply(403, { error: '知らせ方のページから送ってください。' });

  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY) return reply(413, { error: '長すぎます。短くして、もう一度送ってください。' });
  const form = new URLSearchParams(new TextDecoder().decode(body));

  const values = {};
  for (const [key, label, max, required] of FIELDS) {
    values[key] = clean(form.get(key));
    if (required && !values[key]) return reply(400, { error: `「${label}」を書いてください。` });
    if (values[key].length > max) return reply(400, { error: `「${label}」は ${max} 字までです。` });
    const found = personalInfo(values[key]);
    if (found) return reply(400, { error: `「${label}」に${found}のようなものが入っています。公開されるので、消してから送ってください (役場の番号なら、課の名前だけにしてください)。` });
  }

  const tooMany = () => reply(429, { error: '続けて届いているため、いまは送れません。1 分ほど待って、もう一度送ってください。' });
  if (!await allowSender(senderKey(request.headers.get('cf-connecting-ip') ?? ''))) return tooMany();

  const number = newNumber();
  let posting = false;
  try {
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstileSecret, response: form.get('cf-turnstile-response') ?? '' }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await check.json();
    if (!result.success || result.hostname !== config.hostname) {
      return reply(403, { error: '人が送っていることを確かめられませんでした。しばらくしてから、もう一度送ってください。' });
    }
    // 全体の枠は、人の確認が済んだものだけで数える。先に数えると、機械の送信だけで全員を止められる
    if (!await allowAll()) return tooMany();

    posting = true;
    const sent = await fetch(`${config.webhook}?wait=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(toDiscord(values, number, config.forum)),
      signal: AbortSignal.timeout(10000),
    });
    if (sent.status === 429) return reply(503, { error: '込み合っています。1 分ほど待って、もう一度送ってください。' });
    if (!sent.ok) {
      console.error(`discord: ${sent.status}`);
      return reply(502, { error: `いまは受け付けていません。${OTHER_WAYS}` });
    }
    return reply(200, { number });
  } catch (error) {
    console.error(error.name); // 届いた文や webhook の URL は、記録に残さない
    return reply(502, { error: posting
      ? `送れたか確かめられませんでした。もう公開されているかもしれません。番号は ${number} です。`
      : `いまは送れません。${OTHER_WAYS}` });
  }
}
