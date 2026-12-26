// 自治体のページ。cal/<handle>/index.html (build-ics.mjs が生成) から読み込む。
// ics/<handle>/courses.json のコースと町名 (読みつき) から、町名でコースを絞り込む。
const handle = document.documentElement.dataset.city || '';
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 入力と町名をそろえる: 全角英数→半角 (NFKC)、ヶ→け・ヵ→か (鶴ヶ島 = つるがしま も「け」で
// そろうだけで十分)、カタカナ→ひらがな、空白と中黒を除く
const norm = (s) => String(s).normalize('NFKC').replace(/ヶ/g, 'け').replace(/ヵ/g, 'か')
  .replace(/[ァ-ヴ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .replace(/[\s・･]/g, '').toLowerCase();
const AREA_PREVIEW = 12;   // 絞り込み前に見せる町名の数 (残りは「ほか N」で開く)
const NOTE_INLINE = 20;    // この字数までの注記は、1 つの地区だけのものなら町名のすぐ後ろに出す

// 番号だけが違って続く地区 (「東2号（北4線より北）」「東3号（北4線より北）」…) は、3 つ以上なら
// 「東2〜5号（北4線より北）」とまとめる。かっこの中まで同じ文が繰り返される名前だけを対象にする。
function mergeRuns(areas, same) {
  const parts = (a) => a.name.match(/^(\D*)(\d+)(.*[（(].*)$/);
  const out = [];
  for (let i = 0; i < areas.length;) {
    const m = parts(areas[i]);
    let j = i + 1;
    while (m && areas[j]?.name === `${m[1]}${+m[2] + j - i}${m[3]}` && same(areas[i], areas[j])) j++;
    if (j - i >= 3) out.push({ name: `${m[1]}${m[2]}〜${+m[2] + j - i - 1}${m[3]}`, areas: areas.slice(i, j) });
    else { j = i + 1; out.push({ name: areas[i].name, areas: [areas[i]] }); }
    i = j;
  }
  return out;
}

// 対象地区。地区名を先に並べ、注記はその後ろにまとめる。同じ注記は 1 回だけ。
// 全部の地区に当てはまる注記には印を付けず、一部の地区だけの注記は、地区名と注記の両方に ※ の印を付ける。
// rest: 絞り込みで外れた地区の数 (null なら絞り込んでいない)
function areasHtml(areas, rest) {
  const count = new Map();
  for (const { note } of areas) if (note) count.set(note, (count.get(note) || 0) + 1);
  const inline = (a) => a.note && a.note.length <= NOTE_INLINE && count.get(a.note) === 1;
  const notes = [...new Set(areas.filter((a) => a.note && !inline(a)).map((a) => a.note))];
  const common = notes.length === 1 && count.get(notes[0]) === areas.length;
  const mark = (note) => `※${notes.length > 1 ? notes.indexOf(note) + 1 : ''}`;
  const items = mergeRuns(areas, (a, b) => a.note === b.note);
  const itemHtml = ({ name, areas: [a] }) => `<span${rest === null ? '' : ' class="hit"'}>${esc(name)}${
    inline(a) ? `<small> ※${esc(a.note)}</small>` : a.note && !common ? `<sup>${mark(a.note)}</sup>` : ''}</span>`;
  const list = (xs) => xs.map(itemHtml).join('、');
  const head = rest === null ? items.slice(0, AREA_PREVIEW) : items;
  const more = items.slice(head.length);
  const hidden = more.reduce((n, x) => n + x.areas.length, 0) + (rest || 0);
  const names = `対象地区: ${list(head)}${hidden ? ` ほか ${hidden} 区域` : ''}`;
  const seen = new Set(head.map((x) => x.areas[0].note));
  const noteHtml = (note) => {
    const text = `${common ? '※' : mark(note)} ${esc(note)}`;
    // 理由は開いたときだけ見せる。地区で理由が違うときは、どの地区の理由かを添える
    const why = new Map();
    for (const a of areas) if (a.note === note && a.detail) why.set(a.detail, [...(why.get(a.detail) || []), a]);
    const who = (as) => (why.size > 1 ? `${mergeRuns(as, () => true).map((x) => esc(x.name)).join('、')}: ` : '');
    return `<div class="anote${seen.has(note) ? '' : ' more'}">${text}${why.size
      ? `<details><summary>理由</summary>${[...why].map(([t, as]) => `<p>${who(as)}${esc(t)}</p>`).join('')}</details>` : ''}</div>`;
  };
  return (more.length
    ? `<details class="areas"><summary>${names}</summary>${list(more)}</details>`
    : `<p class="areas">${names}</p>`)
    + (notes.length ? `<div class="anotes">${notes.map(noteHtml).join('')}</div>` : '');
}

// 曜日が決められない地区 (courses.json の undetermined)。コースの後に 1 つにまとめ、分かっている曜日だけを書く。
// hits: 絞り込みで残った地区 (コースの slug → 地区)。null なら絞り込んでいない
function undeterminedHtml(city, list, hits) {
  const rows = list.filter((c) => !hits || hits.has(c.slug));
  if (!rows.length) return '';
  // 過ぎた日は書かない
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const md = (iso) => iso.slice(5).split('-').map(Number).join('/');
  const text = (k) => {
    const closed = k.closed.filter((x) => x >= today);
    return `${esc(k.label)}は${esc(k.when.replace('毎週 ', '毎週'))}${closed.length ? `（${closed.map(md).join('、')}は休み）` : ''}`;
  };
  // どの地区でも同じものは、上に 1 回だけ書く
  const common = list[0].known.map(text).filter((t) => list.every((c) => c.known.map(text).includes(t)));
  const row = (c) => {
    const areas = hits ? hits.get(c.slug) : c.areas;
    const known = c.known.map(text).filter((t) => !common.includes(t));
    const why = new Map();
    for (const a of areas) if (a.detail || a.note) why.set(a.detail || a.note, [...(why.get(a.detail || a.note) || []), a]);
    const names = (as) => mergeRuns(as, () => true).map((x) => esc(x.name)).join('、');
    const lines = [...why].map(([t, as]) => `<p>${why.size > 1 ? `${names(as)}: ` : ''}${esc(t)}</p>`);
    const unsure = c.unknown.filter(([, t]) => t >= today);
    if (unsure.length) lines.push(`<p>${unsure.map(([f, t]) => (f === t ? md(f) : `${md(f)}〜${md(t)}`)).join('、')}は、収集があるか分からない。</p>`);
    return `<div class="undet"><p class="areas"><span class="${hits ? 'hit' : 'name'}">${names(areas)}</span></p>
      <p>${[...known, `<b>${c.missing.map(esc).join('と')}は${esc(city)}に確認</b>`].join('。')}</p>${
      lines.length ? `<details><summary>理由</summary>${lines.join('')}</details>` : ''}</div>`;
  };
  return `<div class="course"><h3>曜日が決められない地区</h3>
    <p class="areas">${esc(city)}の資料からは、収集日の一部を決められない地区です。${common.length ? `${common.join('。')}です。` : ''}</p>
    ${rows.map(row).join('')}</div>`;
}

// 収集日などのデータも 10 分ほどブラウザに残るので、読む前に毎回サーバーへ新しいものが無いか確かめる (変わっていなければ中身は送られない)
fetch(`ics/${handle}/courses.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => {
  if (d.official_url) {
    $('official').innerHTML = `${esc(d.city)}の公式案内: <a href="${esc(d.official_url)}" target="_blank" rel="noopener">${esc(d.official_url)}</a>`;
    $('official').hidden = false;
  }
  const withAreas = (c) => ({
    ...c,
    label: `${c.no ? `<small>${esc(c.no)}</small> ` : ''}${esc(c.name || `コース ${c.course}`)}`,
    key: norm(`${c.course} ${c.name}`),
    areas: c.areas.map(([name, yomi, note, detail]) => ({ name, note, detail, key: norm(name), ykey: norm(yomi) })),
  });
  const courses = d.courses.map(withAreas), undetermined = (d.undetermined || []).map(withAreas);
  // 入力例はこの自治体の町名から取る (読みのある最初の町)
  const ex = courses.flatMap((c) => c.areas).find((a) => a.ykey && a.name.length <= 6) || courses[0]?.areas[0];
  if (ex) $('q').placeholder = `例: ${ex.name}${ex.ykey && ex.ykey !== norm(ex.name) ? `、${ex.ykey}` : ''}`;
  const card = (c, hits) => {
    const ics = new URL(`ics/${handle}/${c.slug}.ics`, document.baseURI).href;
    const areas = hits ? areasHtml(hits, c.areas.length - hits.length) : c.areas.length ? areasHtml(c.areas, null) : '';
    return `<div class="course"><h3><a href="cal/${handle}/${c.slug}/">${c.label}</a></h3>${areas}
      <div class="acts">
        <a href="cal/${handle}/${c.slug}/">カレンダーを見る</a>
        <a class="ghost" href="${esc(ics.replace(/^https:/, 'webcal:'))}">カレンダーに追加</a>
        <button class="ghost" data-url="${esc(ics)}">URL をコピー</button>
      </div></div>`;
  };
  function render() {
    const q = norm($('q').value);
    let html;
    if (!q) {
      html = courses.map((c) => card(c)).join('') + undeterminedHtml(d.city, undetermined, null);
    } else {
      const found = [];
      const hitsOf = (c) => c.areas.filter((a) => a.key.includes(q) || (a.ykey && a.ykey.includes(q)));
      const rest = new Map(undetermined.map((c) => [c.slug, hitsOf(c)]).filter(([, hits]) => hits.length));
      for (const c of courses) {
        const hits = hitsOf(c);
        if (hits.length || c.key.includes(q)) found.push([c, hits.length ? hits : null]);
      }
      html = `<p class="count">${found.length ? `${found.length} コース${rest.size ? 'と、曜日が決められない地区' : ''}` : rest.size ? '曜日が決められない地区に入っています。' : '見つかりませんでした。町名の一部だけや、読み (ひらがな) でお試しください。'}</p>`
        + (found.length + rest.size > 1 ? '<p class="hint">同じ町が複数のコースに出るときは、町内の場所や集積所でコースが分かれています。分からなければ町内会や自治体にご確認ください。</p>' : '')
        + found.map(([c, hits]) => card(c, hits)).join('') + undeterminedHtml(d.city, undetermined, rest);
    }
    $('list').innerHTML = html;
  }
  $('list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-url]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.url); b.textContent = 'コピーしました'; }
    catch { prompt('この URL をコピーしてください', b.dataset.url); }
    setTimeout(() => { b.textContent = 'URL をコピー'; }, 1500);
  });
  $('q').addEventListener('input', render);
  render();
}).catch(() => {
  $('err').textContent = 'コースの一覧を読み込めませんでした (再読み込みしてください)。';
  $('err').hidden = false;
});
