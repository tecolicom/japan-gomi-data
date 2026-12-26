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

// 収集日などのデータも 10 分ほどブラウザに残るので、読む前に毎回サーバーへ新しいものが無いか確かめる (変わっていなければ中身は送られない)
fetch(`ics/${handle}/courses.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => {
  if (d.official_url) {
    $('official').innerHTML = `${esc(d.city)}の公式案内: <a href="${esc(d.official_url)}" target="_blank" rel="noopener">${esc(d.official_url)}</a>`;
    $('official').hidden = false;
  }
  const courses = d.courses.map((c) => ({
    ...c,
    label: `${c.no ? `<small>${esc(c.no)}</small> ` : ''}${esc(c.name || `コース ${c.course}`)}`,
    key: norm(`${c.course} ${c.name}`),
    areas: c.areas.map(([name, yomi, note]) => ({ name, note, key: norm(name), ykey: norm(yomi) })),
  }));
  // 入力例はこの自治体の町名から取る (読みのある最初の町)
  const ex = courses.flatMap((c) => c.areas).find((a) => a.ykey && a.name.length <= 6) || courses[0]?.areas[0];
  if (ex) $('q').placeholder = `例: ${ex.name}${ex.ykey && ex.ykey !== norm(ex.name) ? `、${ex.ykey}` : ''}`;
  const card = (c, hits) => {
    const ics = new URL(`ics/${handle}/${c.slug}.ics`, document.baseURI).href;
    const areaHtml = (a, hit) => `<span class="${hit ? 'hit' : ''}">${esc(a.name)}${a.note ? `<small> ※${esc(a.note)}</small>` : ''}</span>`;
    let areas = '';
    if (hits) {
      const rest = c.areas.length - hits.length;
      areas = `<p class="areas">対象地区: ${hits.map((a) => areaHtml(a, true)).join('、')}${rest > 0 ? ` ほか ${rest} 区域` : ''}</p>`;
    } else if (c.areas.length) {
      const head = c.areas.slice(0, AREA_PREVIEW).map((a) => areaHtml(a)).join('、');
      const more = c.areas.slice(AREA_PREVIEW);
      areas = more.length
        ? `<details class="areas"><summary>対象地区: ${head} ほか ${more.length} 区域</summary>${more.map((a) => areaHtml(a)).join('、')}</details>`
        : `<p class="areas">対象地区: ${head}</p>`;
    }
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
      html = courses.map((c) => card(c)).join('');
    } else {
      const found = [];
      for (const c of courses) {
        const hits = c.areas.filter((a) => a.key.includes(q) || (a.ykey && a.ykey.includes(q)));
        if (hits.length || c.key.includes(q)) found.push([c, hits.length ? hits : null]);
      }
      html = `<p class="count">${found.length ? `${found.length} コース` : '見つかりませんでした。町名の一部だけや、読み (ひらがな) でお試しください。'}</p>`
        + (found.length > 1 ? '<p class="hint">同じ町が複数のコースに出るときは、町内の場所や集積所でコースが分かれています。分からなければ町内会や自治体にご確認ください。</p>' : '')
        + found.map(([c, hits]) => card(c, hits)).join('');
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
