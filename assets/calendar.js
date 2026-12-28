// 収集カレンダーの描画。cal/<handle>/<course>/index.html (build-ics.mjs が生成) から読み込む。
// ページは <base href> でサイトの根を指すので、ここの相対パスはサイトの根から解決される。
// 部品は、このファイルと同じ版の置き場 (cal/assets/<版>/) から読む。開いたままのページでは、次の公開でその置き場が
// 消えていることがあるので、そのときだけ、いつも最新がある assets/ から読む
const here = document.currentScript.src;
const part = (name) => import(new URL(name, here)).catch(() => import(new URL(`assets/${name}`, document.baseURI)));
const q = document.documentElement.dataset.course || '';
// 収集日などのデータ (下の fetch) も 10 分ほどブラウザに残るので、読む前に毎回サーバーへ新しいものが無いか確かめる (変わっていなければ中身は送られない)
const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.hidden = false;
  document.getElementById('title').textContent = '収集カレンダー'; };
if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(q)) {
  err('コースが指定されていません。トップページから「カレンダーを見る」で開いてください。');
} else fetch(`ics/${q}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => {
  if (d.areas && d.areas.length) document.getElementById('areas').textContent = '対象地区: ' + d.areas.join('、');
  const ics = new URL(`ics/${q}.ics`, document.baseURI).href;
  document.getElementById('webcal').href = ics.replace(/^https:/, 'webcal:');
  document.getElementById('copy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText(ics); this.textContent = 'コピーしました'; }
    catch { prompt('この URL をコピーしてください', ics); }
    setTimeout(() => { this.textContent = '購読 URL をコピー'; }, 1500);
  });
  if (d.source_url) {
    const s = document.getElementById('source');
    s.href = d.source_url;
    s.hidden = false;
  }
  if (d.yaml_path) {
    const y = document.getElementById('yaml');
    y.href = `https://github.com/tecolicom/japan-gomi-data/blob/main/${d.yaml_path}`;
    y.hidden = false;
  }
  document.getElementById('acts').hidden = false;
  // 印刷用 PDF は新しいタブで見せる。作り終えてから window.open すると、押した操作から時間が空いて
  // ポップアップとして止められるので、押した瞬間に空のタブを開いておき、できたら PDF に差し替える。
  // PDF を画面に出せないブラウザ (navigator.pdfViewerEnabled が false) ではタブを開かず、そのまま保存する。
  // 出す形は押したボタンで決まり (data-pdf。weeks は連続、rows は横一列)、画面の表示とは関係しない。
  for (const button of document.querySelectorAll('[data-pdf]')) button.addEventListener('click', async function () {
    const idle = (this.dataset.idle ??= this.textContent), flat = this.dataset.pdf === 'rows', viewer = navigator.pdfViewerEnabled !== false;
    const tab = viewer ? window.open('', '_blank') : null;
    const say = (s) => { try { tab.document.body.textContent = s; } catch { /* タブが無いか、もう閉じられた */ } };
    if (tab) {
      tab.document.title = idle;
      tab.document.body.style.cssText = 'font:16px/1.8 sans-serif;margin:3em 1.5em';
      say('印刷用PDFを作っています…');
    }
    this.disabled = true;
    this.style.minWidth = `${this.offsetWidth}px`; // 名前が短くなる間も、隣のボタンを動かさない
    this.textContent = '作っています…';
    try {
      const { makePdf } = await part('print-pdf.mjs');
      const { href, name } = await makePdf(latestOnly(), document.baseURI.replace(/[^/]*$/, '') + `cal/${q}/`, flat);
      const opened = tab && !tab.closed;
      // ふだんはボタンだけにする。タブを開けなかったときだけ、このタブで開くリンクを出す
      // (別タブを開けないアプリ内ブラウザでも動くように)
      document.getElementById('pdfopen')?.remove();
      if (opened) {
        say('PDFができました。ここに表示されないときは、端末のダウンロードに保存されていることがあります。');
        tab.location.replace(href);
      } else if (viewer) {
        this.insertAdjacentElement('afterend', Object.assign(document.createElement('a'), { id: 'pdfopen', className: 'ghost', textContent: 'PDFを開く', href }));
      } else Object.assign(document.createElement('a'), { href, download: name }).click();
      this.textContent = idle;
    } catch (e) {
      console.error(e);
      tab?.close();
      this.textContent = '作れませんでした (もう一度押してください)';
    }
    this.disabled = false;
  });

  // 収録期間。一次ソースが裏付ける範囲そのもので、自治体ごとに異なる
  // (4月起点 / 10月起点 / 暦年 / 半期)。この範囲の外は展開していない。
  // 次の版が並んでいる間は periods に全部が入る。period は最新の版で、1 年分の表示と PDF はこれを使う。
  const periods = d.periods || [d.period];
  const pers = periods.map(parsePeriod).filter(Boolean);
  if (pers.length) {
    document.getElementById('period').textContent =
      `収録期間: ${pers.map((p) => `${p.fromJa}〜${p.toJa}`).join('、')} (この範囲の外は一次ソースの裏付けが無いため収録していません)`;
    document.getElementById('period').hidden = false;
  }

  // 収集の有無が確定できない区間。黙って空白にすると「収集なし」に見えるため明示する。
  const unknown = d.unknown || [];
  document.getElementById('unknotes').innerHTML = unknown.map((u) =>
    `<p class="unknote">⚠️ <b>${esc([...new Set([u.from, u.to])].map(jaDate).join('〜'))} は収集日が確定していません。</b>` +
    `自治体の告知をご確認ください。<br><span class="why">${esc(u.reason)}</span></p>`).join('');
  const isUnknown = (iso) => unknown.some((u) => u.from <= iso && iso <= u.to);

  function parsePeriod(p) {
    const m = /^(\d{4})-(\d{2})--(\d{4})-(\d{2})$/.exec(p || '');
    return m ? { fromJa: `${m[1]}年${+m[2]}月`, toJa: `${m[3]}年${+m[4]}月` } : null;
  }
  function jaDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : iso;
  }

  const days = d.days;
  // 表示する月は収録期間から作る。収集日の有無から導くと、収集ゼロの月や
  // 丸ごと unknown の月が黙って抜け落ちてしまう。
  const latest = monthsOf(d.period);
  const months = latest ? periods.flatMap(monthsOf) : [...new Set(Object.keys(days).map((k) => k.slice(0, 7)))].sort();
  if (!months.length) return err('収集日データがありません。');
  // 1 年分をつなげた表示と PDF に渡す、最新の版だけのデータ。前の版の収集日が混ざると「毎週 月・木」などを読み取れない
  function latestOnly() {
    if (periods.length < 2) return d;
    const has = (iso) => latest.includes(iso.slice(0, 7));
    return { ...d, days: Object.fromEntries(Object.entries(days).filter(([k]) => has(k))),
      closed: (d.closed || []).filter(has), unknown: unknown.filter((u) => has(u.from) || has(u.to)) };
  }

  function monthsOf(p) {
    const m = /^(\d{4})-(\d{2})--(\d{4})-(\d{2})$/.exec(p || '');
    if (!m) return null;
    const out = [];
    for (let y = +m[1], mo = +m[2]; y < +m[3] || (y === +m[3] && mo <= +m[4]); mo === 12 ? (mo = 1, y++) : mo++)
      out.push(`${y}-${String(mo).padStart(2, '0')}`);
    return out;
  }
  // 凡例。つなげた表示では、同じ日に出す品目を 1 つの札にまとめるので、札ごとの中身を出す
  const legendOf = (items) => items.map((l) =>
    `<span><span class="chip" style="background:${l.color}">${esc(l.short)}</span>${esc(l.label)}</span>`).join('');

  let idx = 0;
  const today = new Date();
  const tkey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const ti = months.indexOf(tkey);
  if (ti >= 0) idx = ti;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function monthTable(mi) {
    const [y, m] = months[mi].split('-').map(Number);
    const first = new Date(y, m - 1, 1), ndays = new Date(y, m, 0).getDate();
    let html = '<table><thead><tr>' +
      ['日','月','火','水','木','金','土'].map((w, i) =>
        `<th class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</th>`).join('') +
      '</tr></thead><tbody><tr>';
    let col = 0;
    for (let i = 0; i < first.getDay(); i++, col++) html += '<td class="empty"></td>';
    for (let day = 1; day <= ndays; day++) {
      if (col === 7) { html += '</tr><tr>'; col = 0; }
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dow = (first.getDay() + day - 1) % 7;
      const cats = days[iso] || [];
      const unk = isUnknown(iso);
      html += `<td${unk ? ' class="unk" title="収集日が確定していません。自治体の告知をご確認ください"' : ''}>` +
        `<div class="dnum ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}">${day}</div>` +
        (cats.length ? `<div class="chips">${cats.map((c) => {
          const l = d.labels[c] || { short: c, label: c, color: '#888' };
          return `<span class="chip" style="background:${l.color}" title="${esc(l.label)}">${esc(l.short)}</span>`;
        }).join('')}</div>` : '') + '</td>';
      col++;
    }
    for (; col < 7; col++) html += '<td class="empty"></td>';
    return html + '</tr></tbody></table>';
  }

  // 週を途切れさせずにつなげた 1 年分。月が変わるたびにマスを少し右下へずらし、空いた所に曜日を置く。
  // 割り付けは印刷用 PDF と同じ計算 (year-columns.mjs)。列の数は画面の幅で決める。
  const wide = matchMedia('(min-width: 1180px)'), middle = matchMedia('(min-width: 620px)');
  const closed = new Set(d.closed || []);
  const dayColor = (dow) => (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '');
  // 1 日分のマス。cls は月の外枠 (t b l r)、k はずらす回数、head はマスの上に出す曜日
  const dayCell = (c, cls, groups, k = 0, head = '') =>
    `<div class="${[...cls, ...(isUnknown(c.iso) ? ['unk'] : [])].join(' ')}" style="--k:${k}" data-date="${c.iso}">` +
    (cls.includes('b') || cls.includes('r') ? '<b></b>' : '') + head +
    `<div class="dnum${dayColor(c.dow)}">${c.d}</div>` +
    (closed.has(c.iso) ? '<span class="closed">休</span>' : '') +
    groups.filter((g) => g.cats.some((x) => (days[c.iso] || []).includes(x))).map((g) =>
      `<span class="chip" style="background:${g.color}" title="${esc(g.items.join('、'))}">${esc(g.short)}</span>`).join('') + '</div>';
  const groupLegend = (groups) => { document.getElementById('legend').innerHTML = legendOf(groups.map((g) => ({ ...g, label: g.items.join('、') }))); };

  async function weeksView() {
    const { yearColumns, dayGroups, WEEKDAYS } = await part('year-columns.mjs');
    const groups = dayGroups(latestOnly());
    const cols = yearColumns(d.period, wide.matches ? undefined : middle.matches ? 2 : 1);
    const rows = Math.max(...cols.map((c) => c.rows.length)), most = Math.max(...cols.map((c) => c.months.length));
    grid.style.setProperty('--n', most - 1);
    // 1 日に札が 3 つ以上重なるコースでは、次の週にはみ出さないように、どの行も高くする
    const chips = Math.max(...Object.values(days).map((cs) => groups.filter((g) => g.cats.some((x) => cs.includes(x))).length));
    grid.style.setProperty('--row', `${Math.max(56, 18 + 16 * chips)}px`);
    groupLegend(groups);
    return cols.map((col) => {
      const base = col.rows[0].find(Boolean).mi;
      const at = (r, k) => (k >= 0 && k < 7 ? col.rows[r]?.[k]?.mi : undefined);
      const cells = col.rows.flatMap((row, r) => row.map((c, k) => {
        if (!c) return '<div></div>';
        const cls = [['t', -1, 0], ['b', 1, 0], ['l', 0, -1], ['r', 0, 1]].filter(([, dr, dk]) => at(r + dr, k + dk) !== c.mi).map(([n]) => n);
        return dayCell(c, cls, groups, c.mi - base, c.d <= 7 ? `<i class="wd${dayColor(c.dow)}">${WEEKDAYS[c.dow]}</i>` : '');
      })).join('');
      return `<section style="--n:${col.months.length - 1};--rows:${col.months.length === most ? rows : col.rows.length}"><div class="mnames">${col.months.map(({ y, m }, k) =>
        `<h3 style="--k:${k}" aria-label="${y}年${m}月">${(base + k === 0 || m === 1) ? `<small>${y}</small>` : ''}${m}</h3>`).join('')}</div>` +
        `<div class="weeks">${cells}</div></section>`;
    }).join('');
  }

  // 1 か月を横一列にし、曜日を縦にそろえた 1 年分。印刷用 PDF と同じ割り付け (monthRows)。
  // 画面に入りきらない幅では、月の数字を左に残したまま横に動かす (calendar.css の #grid.flat)
  async function rowsView() {
    const { monthRows, dayGroups, WEEKDAYS } = await part('year-columns.mjs');
    const groups = dayGroups(latestOnly()), { months: ms, rows } = monthRows(d.period);
    groupLegend(groups);
    return `<div class="weeks" style="--cols:${rows[0].length}"><span></span>` +
      rows[0].map((_, i) => `<i class="wd${dayColor(i % 7)}">${WEEKDAYS[i % 7]}</i>`).join('') +
      rows.map((row, r) => {
        const { y, m } = ms[r];
        return `<h3 aria-label="${y}年${m}月">${r === 0 || m === 1 ? `<small>${y}</small>` : ''}${m}</h3>` + row.map((c, k) => (c
          ? dayCell(c, ['t', 'b', ...(row[k - 1] ? [] : ['l']), ...(row[k + 1] ? [] : ['r']), ...(c.dow === 0 ? ['w'] : []), ...(c.dow === 6 ? ['e'] : [])], groups)
          : '<div></div>')).join('');
      }).join('') + '</div>';
  }

  // 最初に出す形は URL の ?view= で選べる (値はボタンの data-view。month / year / weeks / rows)。無いか知らない値なら月ごと
  const asked = new URLSearchParams(location.search).get('view');
  let view = [...document.querySelectorAll('#viewtoggle button')].some((b) => b.dataset.view === asked) ? asked : 'month';
  const grid = document.getElementById('grid');
  async function render() {
    const joined = { weeks: weeksView, rows: rowsView }[view], html = await joined?.();
    if (!joined) document.getElementById('legend').innerHTML = legendOf(Object.values(d.labels));
    document.body.classList.toggle('wide', !!joined);
    if (joined) {
      grid.className = view === 'rows' ? 'flat' : 'cont';
      grid.innerHTML = html;
    } else if (view === 'year') {
      grid.className = 'year';
      grid.innerHTML = months.map((mk, mi) => {
        if (latest && !latest.includes(mk)) return '';
        const [y, m] = mk.split('-').map(Number);
        return `<div><h3>${y}年${m}月</h3>${monthTable(mi)}</div>`;
      }).join('');
    } else {
      const [y, m] = months[idx].split('-').map(Number);
      document.getElementById('mtitle').textContent = `${y}年${m}月`;
      document.getElementById('prev').disabled = idx === 0;
      document.getElementById('next').disabled = idx === months.length - 1;
      grid.className = '';
      grid.innerHTML = monthTable(idx);
    }
    document.getElementById('calnav').hidden = view !== 'month';
    for (const b of document.querySelectorAll('#viewtoggle button')) b.setAttribute('aria-pressed', b.dataset.view === view);
  }
  document.getElementById('prev').addEventListener('click', () => { if (idx > 0) { idx--; render(); } });
  document.getElementById('next').addEventListener('click', () => { if (idx < months.length - 1) { idx++; render(); } });
  document.getElementById('viewtoggle').addEventListener('click', (e) => {
    if (!e.target.dataset.view) return;
    view = e.target.dataset.view;
    // 見ている形のまま人に渡せるように URL も変える。相対の「?view=」は <base href> から解決されてしまうので、今の URL から作る。
    // 履歴は増やさない (「戻る」で前のページに戻れるように)
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    history.replaceState(history.state, '', url);
    render();
  });
  for (const mq of [wide, middle]) mq.addEventListener('change', () => { if (view === 'weeks') render(); });
  // ボタンの「1年分」は、実際に並べる月 (最新の版) の長さに合わせる。半年ぶんしか公表しない町も、15 か月ぶんの町もある
  const n = (latest || months).length, span = n === 6 ? '半年分' : n % 12 ? `${n}か月分` : `${n / 12}年分`;
  for (const b of document.querySelectorAll('#viewtoggle button')) b.textContent = b.textContent.replace('1年分', span);
  document.getElementById('viewtoggle').hidden = false;
  return render();
}).catch(() => err('カレンダーデータの読み込みに失敗しました (再読み込みしてください)。'));
