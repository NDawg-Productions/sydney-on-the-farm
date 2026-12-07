/* On the Farm Management: Books, desktop web layout (windows 1024px and wider).
 * Sidebar, KPI row, 12-month chart, and real tables (sortable, filterable, searchable, bulk review, inline category,
 * receipt side panel). Phones keep the layouts in books.js. Nothing here talks to the server except through books.js. */
import * as B from './books.js';
const $ = s => document.querySelector(s), BK = () => B.BK, C = () => B.ctx(), D = () => B.D();
const esc = s => B.esc(s), ic = n => B.ic(n), money = n => B.money(n);
export const desk = () => window.matchMedia('(min-width:1024px)').matches;

/* ---------------- sidebar (Tara's portal, and Sydney's books pages on a computer) ---------------- */
export function railHtml(only) {
  const p = B.perms(), d = D(), snap = C().S.snap, me = (snap.me && snap.me.user && snap.me.user.name) || '';
  const todo = d ? d.expenses.filter(e => e.status !== 'reviewed').length + d.income.filter(x => x.status !== 'reviewed').length : 0;
  const here = (C().S.view || '') + (C().S.arg ? '/' + C().S.arg.split('/')[0] : ''), on = h => here === h || (h === 'books/expenses' && here === 'books/expense') || (h === 'books' && here === 'books/new');
  const items = B.BOOKS_NAV.filter(([h]) => h !== 'books/history' || p.review);
  return `<div class="rail-brand"><img src="icons/badge.svg" alt="" width="44" height="44"><div><b>Sydney’s Books</b><span>Sydney on the Farm</span></div></div>
    ${only ? '' : `<a class="rail-back" href="#/today">${ic('back')}<span>Back to management</span></a>`}
    <nav aria-label="Books sections">${items.map(([h, t, i]) => `<a href="#/${h}" class="${on(h) ? 'on' : ''}" ${on(h) ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span>${h === 'books/review' && todo ? `<b class="count" aria-label="${todo} to review">${todo}</b>` : ''}</a>`).join('')}</nav>
    <div class="rail-me"><b>${esc(me)}</b><span>${esc(B.roleName(snap.me.role || ''))}</span></div>`;
}

/* ---------------- router ---------------- */
export function view(sub, id) {
  const v = { '': home, review: () => expensesPage('review'), expenses: () => expensesPage('expenses'), income, history, reports, yearend: yearEnd, bank, mileage, settings: () => null, expense: () => null, new: () => null }[sub];
  return v ? v() : null;
}
const head = (title, sub, extra = '') => C().header(esc(title), sub || '', { tools: extra + B.yearPicker() });
const toolsRow = (...x) => `<div class="bk-bar">${x.join('')}</div>`;

/* ---------------- small helpers ---------------- */
const mShort = ym => B.mLabel(ym), kfmt = v => Math.abs(v) >= 1000 ? (v < 0 ? '−' : '') + '$' + Math.round(Math.abs(v) / 100) / 10 + 'k' : (v < 0 ? '−$' : '$') + Math.abs(Math.round(v));
const lockedMonth = ymd => { const m = D().months[String(ymd).slice(0, 7)]; return !!(m && m.locked); };
const canEditRow = e => !lockedMonth(e.date) && (B.perms().review || (B.perms().enter && e.status !== 'reviewed'));
const num = v => v == null || v === '' ? '' : money(v);

function sortRows(tab, rows, cols, def) {
  const st = BK().sort[tab] || def; if (!st) return rows; const c = cols.find(x => x.key === st.key); if (!c || !c.val) return rows;
  const dir = st.dir === 'desc' ? -1 : 1;
  return rows.map((r, i) => [r, i]).sort((a, b) => { let x = c.val(a[0]), y = c.val(b[0]); x = x == null ? '' : x; y = y == null ? '' : y;
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true, sensitivity: 'base' }); return dir * cmp || a[1] - b[1]; }).map(x => x[0]);
}
function th(tab, c, def) {
  const st = BK().sort[tab] || def || {}, on = st.key === c.key;
  if (!c.val) return `<th class="${c.cls || ''}">${c.label}</th>`;
  return `<th class="${c.cls || ''}" aria-sort="${on ? (st.dir === 'desc' ? 'descending' : 'ascending') : 'none'}"><button class="bk-th" data-dk="sort" data-tab="${tab}" data-key="${c.key}">${c.label}<span class="bk-arrow" aria-hidden="true">${on ? (st.dir === 'desc' ? '▼' : '▲') : ''}</span></button></th>`;
}
const selectBox = (id, on, label) => `<input type="checkbox" class="bk-cb" data-dk-in="sel" data-id="${esc(id)}" ${on ? 'checked' : ''} aria-label="${esc(label)}">`;

/* ---------------- KPI + chart ---------------- */
const kpi = (label, value, sub, o = {}) => `<${o.href ? 'a href="' + o.href + '"' : 'div'} class="bk-kpi ${o.cls || ''}"><span>${label}</span><b>${value}</b><small>${sub}</small></${o.href ? 'a' : 'div'}>`;
function niceStep(raw) { const mag = Math.pow(10, Math.floor(Math.log10(raw || 1))); return ([1, 2, 2.5, 5, 10].find(s => s * mag >= raw) || 10) * mag; }
function chart(months) {
  const W = 760, H = 280, L = 52, R = 10, T = 12, Bt = 32, pw = W - L - R, ph = H - T - Bt;
  const vals = months.flatMap(m => [m.income, m.expenses + m.square_fees, m.net]); let max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const step = niceStep((max - min) / 4), top = Math.ceil(max / step) * step, bot = Math.floor(min / step) * step, y = v => T + ph * (top - v) / ((top - bot) || 1), gw = pw / 12, bw = gw * .3, y0 = y(0);
  let g = '', ticks = ''; for (let v = bot; v <= top + 1e-9; v += step) ticks += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${kfmt(v)}</text>`;
  const bar = (v, x, cls) => { const yy = y(v), h = Math.max(Math.abs(y0 - yy), v ? 1.5 : 0); return `<rect class="${cls}" x="${x.toFixed(1)}" y="${Math.min(y0, yy).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>`; };
  const pts = [];
  months.forEach((m, i) => { const x = L + i * gw, out = m.expenses + m.square_fees, active = m.income || out;
    g += `<a href="#/books/expenses" data-bk="month" data-month="${m.month}"><title>${B.mLabel(m.month, true)}: sales ${money(m.income)}, costs ${money(out)}, profit ${money(m.net)}</title><rect class="hit" x="${x.toFixed(1)}" y="${T}" width="${gw.toFixed(1)}" height="${ph}"/>${bar(m.income, x + gw * .17, 'c-in')}${bar(out, x + gw * .17 + bw + 3, 'c-out')}<text class="ax" x="${(x + gw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${mShort(m.month)}${m.locked ? ' 🔒' : ''}</text></a>`;
    if (active) pts.push([x + gw / 2, y(m.net), m.net]); });
  const line = pts.length > 1 ? `<polyline class="c-net" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>` : '';
  return `<svg class="bk-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales, costs and profit for each month of ${D().year}">${ticks}<line class="zero" x1="${L}" x2="${W - R}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}"/>${g}${line}${pts.map(p => `<circle class="c-dot ${p[2] < 0 ? 'neg' : ''}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4"/>`).join('')}</svg>
  <div class="bk-legend"><span><i class="c-in"></i>Sales</span><span><i class="c-out"></i>Square fees + expenses</span><span><i class="c-net"></i>Profit</span></div>`;
}

/* ---------------- home / dashboard ---------------- */
function home() {
  const d = D(), r = d.report, p = B.perms(), cm = d.year === +d.today.slice(0, 4) ? +d.today.slice(5, 7) - 1 : 11, m = r.months[cm];
  const todoE = d.expenses.filter(e => e.status !== 'reviewed'), todoI = d.income.filter(x => x.status !== 'reviewed'), todo = todoE.length + todoI.length;
  const noRec = d.expenses.filter(e => !e.has_receipt && e.category !== 'personal' && !e.bank_id).length, bankTodo = d.bank.filter(b => b.status === 'unmatched').length;
  const ready = r.months.filter((x, i) => i < cm + (d.year < +d.today.slice(0, 4) ? 12 : 0) && (x.income || x.expenses) && !x.locked && !x.needs_review);
  const att = [
    [todo ? 'warn' : 'ok', todo ? `${todo} to review` : 'Everything is reviewed', todo ? 'Expenses and cash sales waiting' : 'Nothing is waiting', '#/books/review'],
    [noRec ? 'warn' : 'ok', noRec ? `${noRec} expense${noRec > 1 ? 's' : ''} with no receipt` : 'Every expense has a receipt', 'Cash, e-transfers or bank lines', '#/books/expenses'],
    [r.fees.unknown ? 'warn' : 'ok', r.fees.unknown ? `${r.fees.unknown} Square fee${r.fees.unknown > 1 ? 's' : ''} not reported yet` : 'All Square fees are in', 'Comes from Square (never guessed)', '#/books/income'],
    [bankTodo ? 'warn' : 'ok', bankTodo ? `${bankTodo} bank line${bankTodo > 1 ? 's' : ''} not matched` : 'Bank lines are matched', 'Optional bank CSV', '#/books/bank'],
    [ready.length ? 'info' : 'ok', ready.length ? `${ready.map(x => B.mLabel(x.month)).join(', ')} ready to lock` : 'Nothing to lock yet', p.review ? 'Everything reviewed' : 'Tara locks months once reviewed', '#/books/reports']];
  const hello = p.review ? `Hi ${esc(String(B.meName()).split(' ')[0])}, here are Sydney’s books` : 'receipts, sales &amp; profit';
  const latest = d.expenses.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 8);
  return head('Books', d.year + (p.review ? ' · Accountant view' : '')) + `<p class="script">${hello}</p>
  ${p.enter && !p.review ? `<section class="card bk-drop" data-dk-drop><div>${B.snapBtn('Choose a receipt photo')}<span class="muted">or drop one here</span></div><div class="actionsbar"><a class="btn" href="#/books/new">Add without a photo</a><button class="btn" data-bk="add-income">Cash or market sale</button></div></section>` : ''}
  <div class="bk-kpis">
    ${kpi('Sales so far', money(r.ytd.income), 'This month ' + money(m.income), { href: '#/books/income' })}
    ${kpi('Square fees', money(r.ytd.square_fees), 'This month ' + money(m.square_fees), { href: '#/books/income' })}
    ${kpi('Expenses', money(r.ytd.expenses), 'This month ' + money(m.expenses), { href: '#/books/expenses' })}
    ${kpi('Profit', money(r.ytd.net), 'This month ' + money(m.net), { cls: r.ytd.net < 0 ? 'neg' : 'pos', href: '#/books/reports' })}
    ${kpi('To review', String(todo), todo ? 'Open the queue' : 'All caught up', { cls: todo ? 'warn' : 'ok', href: '#/books/review' })}
    ${kpi('GST paid', money(r.ytd.gst_paid), r.gst_registered ? 'Registered for GST' : 'Not registered (small supplier)', { href: '#/books/reports' })}</div>
  <div class="bk-dgrid"><section class="card bk-chartcard"><h2>Month by month · ${d.year}</h2>${chart(r.months)}</section>
    <section class="card bk-attn"><h2>Needs attention</h2><ul>${att.map(([k, t, s, h]) => `<li class="${k}"><a href="${h}"><b>${t}</b><small>${s}</small></a></li>`).join('')}</ul></section></div>
  <h2 class="bk-h">Months</h2><div class="bk-months">${r.months.map(x => `<a class="bk-month ${x.locked ? 'locked' : ''} ${x.income || x.expenses ? '' : 'quiet'}" href="#/books/expenses" data-bk="month" data-month="${x.month}"><b>${B.mLabel(x.month)}${x.locked ? ' ' + ic('lock') : ''}</b><span>In ${money(x.income)}</span><span>Out ${money(x.expenses + x.square_fees)}</span><strong class="${x.net < 0 ? 'neg' : ''}">${money(x.net)}</strong>${x.needs_review ? `<em>${x.needs_review} to review</em>` : ''}</a>`).join('')}</div>
  <section class="card"><div class="bk-sechead"><h2>Latest expenses</h2><a class="linkbtn" href="#/books/expenses">All expenses</a></div>
  <div class="bk-tablewrap"><table class="bk-dt"><thead><tr><th>Date</th><th>Vendor</th><th>Category</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>${latest.map(e => `<tr><td>${esc(B.day(e.date))}</td><td><a href="#/books/expense/${esc(e.id)}"><b>${esc(e.vendor)}</b></a></td><td>${esc(e.category_label)}</td><td class="num">${money(e.total)}</td><td>${B.statusPill(e.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing yet.</td></tr>'}</tbody></table></div></section>`;
}

/* ---------------- expenses + review ---------------- */
const EXP_COLS = [
  { key: 'date', label: 'Date', val: e => e.date }, { key: 'vendor', label: 'Vendor / note', val: e => e.vendor }, { key: 'cat', label: 'Category', val: e => e.category_label },
  { key: 'line', label: 'T2125', val: e => e.t2125, cls: 'mono opt' }, { key: 'total', label: 'Total', val: e => e.total, cls: 'num' }, { key: 'gst', label: 'GST', val: e => e.gst, cls: 'num opt' },
  { key: 'pay', label: 'Paid with', val: e => e.payment_method, cls: 'opt' }, { key: 'rec', label: 'Receipt', val: e => (e.has_receipt ? 1 : 0), cls: 'ctr' }, { key: 'status', label: 'Status', val: e => e.status }, { key: 'by', label: 'Entered by', val: e => e.entered_by, cls: 'opt' }];
function filterExp(tab) {
  const f = BK().dkf[tab], q = (f.q || '').trim().toLowerCase();
  return D().expenses.filter(e => (f.status === 'all' || (f.status === 'todo' ? e.status !== 'reviewed' : f.status === 'reviewed' ? e.status === 'reviewed' : !e.has_receipt)) && (f.month === 'all' || e.date.slice(0, 7) === f.month) && (f.cat === 'all' || e.category === f.cat)
    && (!q || [e.vendor, e.note, e.category_label, e.payment_method, e.entered_by, e.t2125, e.date, String(e.total)].join(' ').toLowerCase().includes(q)));
}
function filterBar(tab, o = {}) {
  const f = BK().dkf[tab], d = D(), dirty = f.q || f.month !== 'all' || f.cat !== 'all' || (!o.fixedStatus && f.status !== 'all');
  return toolsRow(`<label class="bk-search">${ic('search')}<span class="sr">Search</span><input type="search" data-dk-in="q" data-tab="${tab}" placeholder="Search vendor, note, amount…" value="${esc(f.q)}" autocomplete="off"></label>`,
    o.fixedStatus ? '' : `<label class="bk-sel2"><span class="sr">Status</span><select data-dk-in="status" data-tab="${tab}">${[['all', 'All statuses'], ['todo', 'Needs review'], ['reviewed', 'Reviewed'], ['noreceipt', 'No receipt']].map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`,
    `<label class="bk-sel2"><span class="sr">Month</span><select data-dk-in="month" data-tab="${tab}"><option value="all">All of ${d.year}</option>${d.report.months.map(m => `<option value="${m.month}" ${f.month === m.month ? 'selected' : ''}>${B.mLabel(m.month, true)}${m.locked ? ' (locked)' : ''}</option>`).join('')}</select></label>`,
    `<label class="bk-sel2"><span class="sr">Category</span><select data-dk-in="cat" data-tab="${tab}"><option value="all">All categories</option>${B.cats().map(c => `<option value="${c.key}" ${f.cat === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>`,
    dirty ? `<button class="linkbtn" data-dk="clear" data-tab="${tab}">Clear filters</button>` : '', '<span class="bk-grow"></span>', o.right || '');
}
function bulkBar(extra) {
  const n = BK().sel.size; if (!n || !B.perms().review) return '';
  return `<div class="bk-bulk" role="region" aria-label="Selected entries"><b>${n} selected</b><button class="btn primary small-btn" data-dk="review-sel">${ic('check')} Mark reviewed</button>
    <label class="bk-sel2"><span class="sr">Change category</span><select data-dk-in="bulkcat"><option value="">Change category…</option>${B.cats().map(c => `<option value="${c.key}">${esc(c.label)}</option>`).join('')}</select></label>${extra || ''}<button class="linkbtn" data-dk="sel-clear">Clear</button></div>`;
}
function expRow(e, bulk) {
  const edit = canEditRow(e), open = BK().panel === e.id;
  const cat = edit ? `<select class="bk-incat" data-dk-in="cat1" data-id="${esc(e.id)}" aria-label="Category for ${esc(e.vendor)}">${B.cats().map(c => `<option value="${c.key}" ${e.category === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}${B.cat(e.category) ? '' : `<option selected>${esc(e.category_label)}</option>`}</select>` : esc(e.category_label);
  return `<tr class="${open ? 'open' : ''} ${e.status === 'reviewed' ? '' : 'todo'}" data-dk-row="${esc(e.id)}">${bulk ? `<td class="bk-chk">${selectBox(e.id, BK().sel.has(e.id), 'Select ' + e.vendor)}</td>` : ''}
    <td class="nowrap">${esc(B.day(e.date))}</td><td><b>${esc(e.vendor)}</b>${e.note ? `<small>${esc(e.note)}</small>` : ''}${e.business_pct < 100 ? `<small>${e.business_pct}% business</small>` : ''}</td><td>${cat}</td><td class="mono opt">${esc(e.t2125)}</td>
    <td class="num">${money(e.total)}</td><td class="num opt">${num(e.gst)}</td><td class="opt">${esc(e.payment_method)}</td><td class="ctr">${e.has_receipt ? `<span class="ok-text" title="Receipt saved">${ic('receipt')}</span>` : '<span class="warn-text" title="No receipt">—</span>'}</td><td>${B.statusPill(e.status)}</td><td class="opt">${esc(e.entered_by)}</td></tr>`;
}
function incRow(x, bulk) {
  return `<tr data-dk-inc="${esc(x.id)}" class="${x.status === 'reviewed' ? '' : 'todo'}">${bulk ? `<td class="bk-chk">${selectBox(x.id, BK().sel.has(x.id), 'Select ' + x.description)}</td>` : ''}<td class="nowrap">${esc(B.day(x.date))}</td><td><b>${esc(x.description)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}</td><td>${x.kind === 'other' ? 'Other income' : 'Cash / market sale'}</td><td>${esc(x.method)}</td><td class="num">${money(x.amount)}</td><td class="num">${num(x.gst || '')}</td><td>${B.statusPill(x.status)}</td><td>${esc(x.entered_by)}</td></tr>`;
}
function expensesPage(tab) {
  const d = D(), p = B.perms(), f = BK().dkf[tab], bulk = p.review, list = sortRows(tab, filterExp(tab), EXP_COLS, { key: 'date', dir: 'desc' }), def = { key: 'date', dir: 'desc' };
  const total = list.reduce((n, e) => n + e.total, 0), gst = list.reduce((n, e) => n + (e.gst || 0), 0), ids = list.map(e => e.id);
  BK().order = ids; BK().visible = ids.concat(tab === 'review' ? d.income.filter(x => x.status !== 'reviewed').map(x => x.id) : []);
  const e = BK().panel && d.expenses.find(x => x.id === BK().panel), incTodo = tab === 'review' ? d.income.filter(x => x.status !== 'reviewed') : [];
  const toolbar = filterBar(tab, { fixedStatus: tab === 'review', right: `${p.enter && !p.review ? B.snapBtn('Snap a receipt') : ''}<button class="btn" data-dk="csv-exp" data-tab="${tab}">${ic('download')} Export CSV</button>` });
  const cols = EXP_COLS.map(c => th(tab, c, def)).join('');
  const table = `<div class="bk-tablewrap"><table class="bk-dt bk-exp"><thead><tr>${bulk ? `<th class="bk-chk"><input type="checkbox" class="bk-cb" data-dk-in="selall" data-tab="${tab}" ${ids.length && ids.every(i => BK().sel.has(i)) ? 'checked' : ''} aria-label="Select all shown"></th>` : ''}${cols}</tr></thead>
    <tbody>${list.map(x => expRow(x, bulk)).join('') || `<tr><td colspan="${EXP_COLS.length + 1}" class="muted bk-empty">${tab === 'review' && !incTodo.length ? 'Nothing to review. All caught up.' : 'No expenses match these filters.'}</td></tr>`}</tbody>
    <tfoot><tr><th colspan="${bulk ? 5 : 4}">${list.length} expense${list.length === 1 ? '' : 's'}</th><th class="num">${money(total)}</th><th class="num">${money(gst)}</th><th colspan="4"></th></tr></tfoot></table></div>`;
  const incTable = tab === 'review' ? `<section class="card"><div class="bk-sechead"><h2>Cash and market sales to review</h2></div><div class="bk-tablewrap"><table class="bk-dt"><thead><tr>${bulk ? '<th class="bk-chk"></th>' : ''}<th>Date</th><th>What</th><th>Kind</th><th>Paid by</th><th class="num">Amount</th><th class="num">GST</th><th>Status</th><th>Entered by</th></tr></thead><tbody>${incTodo.map(x => incRow(x, bulk)).join('') || `<tr><td colspan="${bulk ? 9 : 8}" class="muted bk-empty">None waiting.</td></tr>`}</tbody></table></div></section>` : '';
  const title = tab === 'review' ? 'To review' : 'Expenses', sub = tab === 'review' ? (list.length + incTodo.length) + ' waiting' : d.year + ' · ' + d.expenses.length + ' entries';
  if (e && e.has_receipt && !BK().img[e.id] && !BK().imgBusy[e.id]) setTimeout(() => loadImg(e.id), 0);
  return head(title, sub) + `<div class="bk-dwrap ${e ? 'has-panel' : ''}"><div class="bk-main">${tab === 'review' && !p.review ? '<p class="note">Tara reviews these. You can still change an entry until it is reviewed.</p>' : ''}<section class="card bk-tcard">${toolbar}${bulkBar()}${table}</section>${incTable}</div>${e ? panel(e) : ''}</div>`;
}
function panel(e) {
  const p = B.perms(), img = BK().img[e.id], i = BK().order.indexOf(e.id), locked = lockedMonth(e.date), dl = (k, v) => v === '' || v == null ? '' : `<dt>${k}</dt><dd>${v}</dd>`;
  const pic = !e.has_receipt ? `<div class="bk-nopic">${ic('receipt')}<p>No receipt photo.${e.bank_id ? ' Matched to a bank line.' : ''}</p></div>` : img && img.indexOf('pdf:') === 0 ? `<div class="bk-nopic"><p>PDF receipt</p><a class="btn" href="${esc(img.slice(4))}" target="_blank" rel="noopener">Open the PDF</a></div>` : img && img.indexOf('err:') === 0 ? `<p class="note warn">${esc(img.slice(4))}</p>` : img ? `<img src="${esc(img)}" alt="Receipt from ${esc(e.vendor)}">` : '<div class="empty"><div class="spinner" aria-hidden="true"></div><p>Loading the receipt…</p></div>';
  return `<aside class="bk-panel card" aria-label="Receipt and details">
    <header><div><b>${esc(e.vendor)}</b><small>${esc(B.day(e.date))} · ${money(e.total)}</small></div><div class="bk-pnav"><button class="iconbtn" data-dk="pn" data-dir="-1" ${i <= 0 ? 'disabled' : ''} aria-label="Previous expense">${ic('back')}</button><button class="iconbtn" data-dk="pn" data-dir="1" ${i < 0 || i >= BK().order.length - 1 ? 'disabled' : ''} aria-label="Next expense">${ic('next')}</button><button class="iconbtn" data-dk="close" aria-label="Close panel (Esc)">${ic('x')}</button></div></header>
    <div class="bk-pic">${pic}</div>
    <dl class="bk-dl">${dl('Category', esc(e.category_label) + (e.t2125 ? ' · line ' + esc(e.t2125) : ''))}${dl('Total / GST', money(e.total) + ' / ' + (e.gst != null ? money(e.gst) : '—'))}${dl('Paid with', esc(e.payment_method))}${e.business_pct < 100 ? dl('Business use', e.business_pct + '%') : ''}${dl('Note', esc(e.note))}${dl('Status', B.statusPill(e.status))}${dl('Added', esc(e.entered_by) + ' ' + esc(e.entered_at))}${dl('Reviewed', e.reviewed_by ? esc(e.reviewed_by) + ' ' + esc(e.reviewed_at) : '')}${dl('Auto-read', esc(e.ocr))}</dl>
    ${locked ? `<p class="note warn">${ic('lock')} ${B.mLabel(e.date.slice(0, 7), true)} is locked.</p>` : ''}
    <div class="actionsbar"><a class="btn" href="#/books/expense/${esc(e.id)}">${canEditRow(e) ? 'Edit details' : 'Open'}</a>${p.review && e.status !== 'reviewed' && !locked ? `<button class="btn primary" data-dk="review-one" data-id="${esc(e.id)}">${ic('check')} Mark reviewed</button>` : ''}${p.review && e.receipt_url ? `<a class="linkbtn" href="${esc(e.receipt_url)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</div></aside>`;
}
async function loadImg(id) {
  const bk = BK(); if (bk.imgBusy[id]) return; bk.imgBusy[id] = 1;
  try {
    const r = await C().api.call('booksReceiptImage', { expense_id: id }), b64 = r.result.data.replace(/-/g, '+').replace(/_/g, '/');
    if (/pdf/.test(r.result.mime)) { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); bk.img[id] = 'pdf:' + URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); }
    else bk.img[id] = 'data:' + r.result.mime + ';base64,' + b64;
  } catch (e) { bk.img[id] = 'err:' + e.message; }
  delete bk.imgBusy[id]; if (C().S.view === 'books' && bk.panel === id) C().render();
}

/* ---------------- income ---------------- */
const ORD_COLS = [{ key: 'date', label: 'Date', val: o => o.date }, { key: 'order', label: 'Order', val: o => o.order_id }, { key: 'method', label: 'Paid by', val: o => o.method }, { key: 'amount', label: 'Amount', val: o => o.amount, cls: 'num' },
  { key: 'fee', label: 'Square fee', val: o => o.fee, cls: 'num' }, { key: 'net', label: 'Take-home', val: o => o.net, cls: 'num' }, { key: 'note', label: 'Fee note', val: o => o.fee_note }];
function income() {
  const d = D(), r = d.report, p = B.perms(), q = (BK().dkf.income.q || '').trim().toLowerCase(), def = { key: 'date', dir: 'desc' };
  const orders = sortRows('orders', d.orders.filter(o => !q || [o.order_id, o.method, o.date, String(o.amount)].join(' ').toLowerCase().includes(q)), ORD_COLS, def);
  const takeHome = o => o.net != null ? o.net : (o.fee != null ? Math.round((o.amount - o.fee) * 100) / 100 : null);
  const man = d.income.slice().sort((a, b) => a.date < b.date ? 1 : -1), bulk = p.review;
  BK().visible = man.map(x => x.id); BK().order = [];
  return head('Income', 'Paid orders + cash sales · ' + d.year, `<button class="btn" data-bk="csv" data-what="income">${ic('download')} Export CSV</button>`) + `
  <p class="note">Orders count automatically when they are marked Paid. Square fees and take-home come from the order Sheet (read from Square, never guessed). Add sales here only when they are <b>not</b> orders, like cash at a market.</p>
  <div class="bk-kpis four">${kpi('Paid orders', money(r.ytd.orders), d.orders.length + ' orders')}${kpi('Square fees', money(r.ytd.square_fees), r.fees.unknown ? r.fees.unknown + ' not reported yet' : 'All reported')}${kpi('Take-home after fees', money(r.ytd.orders - r.ytd.square_fees), 'Orders only')}${kpi('Cash and other income', money(r.ytd.manual_sales + r.ytd.other_income), d.income.length + ' entries')}</div>
  <section class="card"><div class="bk-sechead"><h2>Paid orders</h2><label class="bk-search">${ic('search')}<span class="sr">Search orders</span><input type="search" data-dk-in="q" data-tab="income" placeholder="Search orders…" value="${esc(BK().dkf.income.q)}" autocomplete="off"></label></div>
  <div class="bk-tablewrap"><table class="bk-dt"><thead><tr>${ORD_COLS.map(c => th('orders', c, def)).join('')}</tr></thead><tbody>${orders.map(o => `<tr><td class="nowrap">${esc(B.day(o.date))}</td><td class="mono">${esc(o.order_id)}</td><td>${esc(o.method)}</td><td class="num">${money(o.amount)}</td><td class="num">${o.fee != null ? money(o.fee) : (/square/i.test(o.method) ? '<span class="muted">waiting</span>' : '—')}</td><td class="num">${takeHome(o) != null ? money(takeHome(o)) : '—'}</td><td class="small muted">${esc(o.fee_note)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted bk-empty">No paid orders match.</td></tr>'}</tbody>
  <tfoot><tr><th colspan="3">${orders.length} order${orders.length === 1 ? '' : 's'}</th><th class="num">${money(orders.reduce((n, o) => n + o.amount, 0))}</th><th class="num">${money(orders.reduce((n, o) => n + (o.fee || 0), 0))}</th><th class="num">${money(orders.reduce((n, o) => n + (takeHome(o) || 0), 0))}</th><th></th></tr></tfoot></table></div></section>
  <section class="card"><div class="bk-sechead"><h2>Cash and market sales</h2>${p.enter ? `<button class="btn" data-bk="add-income">${ic('plus')} Add a sale</button>` : ''}</div>${bulkBar()}
  <div class="bk-tablewrap"><table class="bk-dt"><thead><tr>${bulk ? '<th class="bk-chk"></th>' : ''}<th>Date</th><th>What</th><th>Kind</th><th>Paid by</th><th class="num">Amount</th><th class="num">GST</th><th>Status</th><th>Entered by</th></tr></thead><tbody>${man.map(x => incRow(x, bulk)).join('') || `<tr><td colspan="${bulk ? 9 : 8}" class="muted bk-empty">No cash sales yet.</td></tr>`}</tbody></table></div></section>`;
}

/* ---------------- reports ---------------- */
function reports() {
  const z = v => v ? money(v) : '<span class="muted">–</span>', LONG = B.MONTHS_LONG;
  const d = D(), r = d.report, p = B.perms(), byCat = Object.entries(r.ytd.by_category).sort((a, b) => b[1] - a[1]), tot = byCat.reduce((n, x) => n + x[1], 0) || 1;
  return head('Reports', d.year + ' · cash basis (when paid)', `<button class="btn" data-bk="csv" data-what="months">${ic('download')} Monthly CSV</button><a class="btn primary" href="#/books/yearend">${ic('print')} Year-end</a>`) + `
  <section class="card"><h2>Sales, costs and profit</h2>${chart(r.months)}</section>
  <section class="card"><h2>Month by month</h2><div class="bk-tablewrap"><table class="bk-dt compact"><thead><tr><th>Month</th><th class="num">Orders</th><th class="num">Cash sales</th><th class="num">Sales</th><th class="num">Square fees</th><th class="num">Expenses</th><th class="num">Profit</th><th class="num">GST collected</th><th class="num">GST paid</th><th class="num">To review</th><th class="num">No receipt</th>${p.review ? '<th>Lock</th>' : '<th>Locked</th>'}</tr></thead><tbody>
  ${r.months.map(m => `<tr class="${m.locked ? 'locked' : ''}"><td class="nowrap"><b>${LONG[+m.month.slice(5) - 1]}</b></td><td class="num">${z(m.orders)}</td><td class="num">${z(m.manual_sales + m.other_income)}</td><td class="num">${z(m.income)}</td><td class="num">${z(m.square_fees)}</td><td class="num">${z(m.expenses)}</td><td class="num ${m.net < 0 ? 'warn-text' : ''}"><b>${m.income || m.expenses ? money(m.net) : '–'}</b></td><td class="num">${z(m.gst_collected)}</td><td class="num">${z(m.gst_paid)}</td><td class="num">${m.needs_review ? `<span class="pill bk-todo">${m.needs_review}</span>` : '–'}</td><td class="num">${m.receipts_missing || '–'}</td>
    <td>${p.review ? `<button class="chip ${m.locked ? 'on' : ''}" data-bk="lock" data-month="${m.month}" data-locked="${m.locked ? 1 : 0}" aria-label="${m.locked ? 'Unlock' : 'Lock'} ${B.mLabel(m.month, true)}">${ic('lock')} ${m.locked ? 'Locked' : 'Lock'}</button>` : (m.locked ? ic('lock') + ' Locked' : '')}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th>Year to date</th><th class="num">${money(r.ytd.orders)}</th><th class="num">${money(r.ytd.manual_sales + r.ytd.other_income)}</th><th class="num">${money(r.ytd.income)}</th><th class="num">${money(r.ytd.square_fees)}</th><th class="num">${money(r.ytd.expenses)}</th><th class="num">${money(r.ytd.net)}</th><th class="num">${money(r.ytd.gst_collected)}</th><th class="num">${money(r.ytd.gst_paid)}</th><th></th><th></th><th></th></tr></tfoot></table></div>
  <p class="small muted">Profit = sales − Square fees − expenses (business part; meals at 50%). Home costs and big equipment are shown separately on the year-end summary. ${p.review ? 'Locking a month stops anyone changing it until you unlock it.' : ''}</p></section>
  <div class="bk-two"><section class="card"><h2>Expenses by category</h2><table class="bk-dt"><thead><tr><th>Category</th><th class="mono">T2125</th><th class="num">Amount</th><th class="bk-share">Share</th></tr></thead><tbody>
  ${byCat.map(([k, v]) => { const c = B.cat(k); return `<tr><td>${esc(c ? c.label : k)}</td><td class="mono">${esc(c && c.line ? c.line : '')}</td><td class="num">${money(v)}</td><td class="bk-share"><span class="bk-meter"><span data-w="${Math.max(2, Math.round(100 * v / tot))}"></span></span></td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">No expenses yet.</td></tr>'}
  ${r.ytd.square_fees ? `<tr><td>Square fees (from orders)</td><td class="mono">8710</td><td class="num">${money(r.ytd.square_fees)}</td><td></td></tr>` : ''}</tbody></table></section>
  <section class="card"><h2>GST</h2><div class="bk-kpis two">${kpi('Collected', money(r.ytd.gst_collected), 'From manual sales')}${kpi('Paid on expenses', money(r.ytd.gst_paid), r.gst_registered ? 'Taken off each expense' : 'Part of each expense’s cost')}</div>
  <p class="small muted">${r.gst_registered ? 'Set as registered for GST: the GST on expenses is taken off each expense (claimed back on the GST return).' : 'Set as not registered for GST (a “small supplier”). GST paid is part of each expense’s cost and cannot be claimed back. Orders do not record GST.'} Verify with CRA: <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/when-register-charge.html" target="_blank" rel="noopener">the $30,000 small-supplier rule</a>.</p></section></div>`;
}

/* ---------------- year-end (the markup comes from books.js; CSS lays it out in two columns) ---------------- */
function yearEnd() { return null; }

/* ---------------- history ---------------- */
const HIST_COLS = [{ key: 'when', label: 'When', val: h => h.when }, { key: 'who', label: 'Who', val: h => h.who }, { key: 'action', label: 'What', val: h => h.action }, { key: 'record', label: 'Record', val: h => h.record }, { key: 'field', label: 'Field', val: h => h.field }, { key: 'before', label: 'Before' }, { key: 'after', label: 'After' }];
function history() {
  const p = B.perms(); if (!p.review) return head('History', '') + '<p class="note">Only Tara can see the edit history.</p>';
  if (!BK().history) { B.loadHistory(); return head('Edit history', '') + '<div class="empty"><div class="spinner"></div></div>'; }
  const f = BK().dkf.history, q = f.q.trim().toLowerCase(), all = BK().history, whos = [...new Set(all.map(h => h.who))].sort(), acts = [...new Set(all.map(h => h.action))].sort();
  const rows = sortRows('history', all.filter(h => (f.who === 'all' || h.who === f.who) && (f.action === 'all' || h.action === f.action) && (!q || [h.who, h.action, h.record, h.field, h.before, h.after].join(' ').toLowerCase().includes(q))), HIST_COLS, null);
  return head('Edit history', 'Every change: who, when, before and after', `<button class="btn small-btn" data-bk="history-reload">Refresh</button><button class="btn" data-dk="csv-hist">${ic('download')} Export CSV</button>`) + `<section class="card bk-tcard">${toolsRow(`<label class="bk-search">${ic('search')}<span class="sr">Search</span><input type="search" data-dk-in="q" data-tab="history" placeholder="Search records, fields, values…" value="${esc(f.q)}" autocomplete="off"></label>`,
    `<label class="bk-sel2"><span class="sr">Who</span><select data-dk-in="who" data-tab="history"><option value="all">Everyone</option>${whos.map(w => `<option ${f.who === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>`,
    `<label class="bk-sel2"><span class="sr">What</span><select data-dk-in="action" data-tab="history"><option value="all">All changes</option>${acts.map(w => `<option ${f.action === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>`, `<span class="bk-grow"></span><span class="muted small">${rows.length} of ${all.length}</span>`)}
  <div class="bk-tablewrap"><table class="bk-dt bk-hist"><thead><tr>${HIST_COLS.map(c => th('history', c, null)).join('')}</tr></thead><tbody>${rows.map(h => `<tr><td class="nowrap small">${esc(h.when)}</td><td>${esc(h.who)}</td><td>${esc(h.action)}</td><td class="mono small">${h.record && /^EX-/.test(h.record) ? `<a href="#/books/expense/${esc(h.record)}">${esc(h.record)}</a>` : esc(h.record)}</td><td>${esc(h.field)}</td><td class="small">${esc(h.before)}</td><td class="small">${esc(h.after)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted bk-empty">No changes match.</td></tr>'}</tbody></table></div></section>`;
}

/* ---------------- bank (optional) ---------------- */
function bank() {
  const d = D(), p = B.perms(), q = (BK().dkf.bank.q || '').trim().toLowerCase(), all = BK().bankFilter === 'all';
  const list = d.bank.filter(b => (all || b.status === 'unmatched') && (!q || [b.description, b.account, b.status, String(b.amount)].join(' ').toLowerCase().includes(q))).sort((a, b) => a.date < b.date ? 1 : -1);
  return head('Bank statement', 'Optional · money out with no receipt') + `<p class="note">Income already comes from Square, so this is only for spotting money that went out without a receipt. Download a CSV from online banking, then choose it here. Nothing connects to the bank.</p>${B.bankImport()}
  <section class="card bk-tcard">${toolsRow(`<label class="bk-search">${ic('search')}<span class="sr">Search</span><input type="search" data-dk-in="q" data-tab="bank" placeholder="Search bank lines…" value="${esc(BK().dkf.bank.q)}" autocomplete="off"></label>`,
    `<button class="chip ${all ? '' : 'on'}" data-bk="bankf" data-v="todo">Money out, not matched (${d.bank.filter(b => b.status === 'unmatched').length})</button><button class="chip ${all ? 'on' : ''}" data-bk="bankf" data-v="all">All lines (${d.bank.length})</button>`)}
  <div class="bk-tablewrap"><table class="bk-dt"><thead><tr><th>Date</th><th>Description</th><th>Account</th><th class="num">Amount</th><th>Status</th><th>${p.enter ? 'Match it' : ''}</th></tr></thead><tbody>${list.map(b => { const sug = d.bank_suggestions[b.id] || [];
    return `<tr><td class="nowrap">${esc(B.day(b.date))}</td><td><b>${esc(b.description || '(no description)')}</b></td><td>${esc(b.account)}</td><td class="num ${b.amount >= 0 ? 'ok-text' : ''}">${money(b.amount)}</td><td>${esc(b.status)}${b.expense_id ? ` · <a href="#/books/expense/${esc(b.expense_id)}">expense</a>` : ''}</td>
    <td class="bk-acts">${b.status === 'unmatched' && p.enter ? `${sug.map(s => `<button class="btn small-btn primary" data-bk="bank-match" data-id="${esc(b.id)}" data-exp="${esc(s.id)}">${ic('check')} ${esc(s.vendor)}, ${esc(B.day(s.date))}</button>`).join('')}<button class="btn small-btn" data-bk="bank-make" data-id="${esc(b.id)}">Make an expense</button><button class="btn small-btn" data-bk="bank-set" data-id="${esc(b.id)}" data-v="personal">Personal</button>` : ''}${b.status === 'personal' && p.enter ? `<button class="linkbtn" data-bk="bank-set" data-id="${esc(b.id)}" data-v="unmatched">Undo personal</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted bk-empty">Nothing to look at.</td></tr>'}</tbody></table></div></section>`;
}

/* ---------------- mileage ---------------- */
function mileage() {
  const d = D(), p = B.perms(), km = d.trips.reduce((n, t) => n + t.km, 0);
  return head('Mileage log', Math.round(km * 10) / 10 + ' km in ' + d.year, `<button class="btn" data-bk="csv" data-what="mileage">${ic('download')} Export CSV</button>`) + `
  <p class="note">CRA asks for each business trip: date, where, why and kilometres, plus the odometer at the start and end of the year. Fuel and car costs go in Expenses as “Vehicle”.</p>
  <div class="bk-two wide-left">${p.enter ? `<form data-pform="bk" data-bkform="trip" class="card stack"><h2>Add a trip</h2><div class="row2"><label class="field"><span>Date</span><input name="date" type="date" required value="${esc(d.today)}" max="${esc(d.today)}"></label><label class="field"><span>Kilometres</span><input name="km" required inputmode="decimal" placeholder="34"></label></div>
    <label class="field"><span>Purpose</span><input name="purpose" required maxlength="120" placeholder="Thursday pickups: Spruce Grove + Devon"></label><label class="field"><span>From / to (optional)</span><input name="from_to" maxlength="120" placeholder="Farm → Tri Leisure Centre → Devon rink → farm"></label><button class="btn primary" type="submit">Add trip</button></form>` : ''}
  <section class="card"><div class="bk-tablewrap"><table class="bk-dt"><thead><tr><th>Date</th><th>Purpose</th><th>From / to</th><th class="num">Km</th><th>By</th><th></th></tr></thead><tbody>${d.trips.slice().sort((a, b) => a.date < b.date ? 1 : -1).map(t => `<tr><td class="nowrap">${esc(B.day(t.date))}</td><td><b>${esc(t.purpose)}</b></td><td>${esc(t.from_to)}</td><td class="num">${t.km}</td><td>${esc(t.entered_by)}</td><td>${p.enter ? `<button class="iconbtn" data-bk="del-trip" data-id="${esc(t.id)}" aria-label="Delete trip">${ic('x')}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted bk-empty">No trips yet.</td></tr>'}</tbody><tfoot><tr><th colspan="3">Total</th><th class="num">${Math.round(km * 10) / 10}</th><th colspan="2"></th></tr></tfoot></table></div></section></div>`;
}

/* ---------------- events (desktop only; the phone handlers are in books.js) ---------------- */
const rerender = () => C().render();
function keepFocus(sel) { rerender(); const el = $(sel); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* not text */ } } }
async function reviewIds(ids) {
  const ex = ids.filter(i => /^EX-/.test(i)), inc = ids.filter(i => /^IN-/.test(i)); let ok = true;
  if (ex.length) ok = !!(await B.act('booksReview', { kind: 'expense', ids: ex }, ex.length + ' marked reviewed.')) && ok;
  if (inc.length) ok = !!(await B.act('booksReview', { kind: 'income', ids: inc }, inc.length + ' marked reviewed.')) && ok;
  return ok;
}
function catArgs(e, key) { const a = { id: e.id, date: e.date, vendor: e.vendor, total: e.total, gst: e.gst == null ? '' : e.gst, category: key, payment_method: e.payment_method, business_pct: e.business_pct, note: e.note }; if (B.perms().review) a.status = e.status; return a; }
async function setCategory(ids, key) {
  const list = ids.map(i => D().expenses.find(x => x.id === i)).filter(Boolean).filter(e => e.category !== key && canEditRow(e)); if (!list.length) return C().toast('Nothing to change.');
  let n = 0; try { for (const e of list) { B.took(await C().api.call('booksSaveExpense', Object.assign({ year: BK().year }, catArgs(e, key)))); n++; } C().toast(n === 1 ? 'Category changed.' : n + ' categories changed.'); }
  catch (x) { C().toast(x.message, true); } rerender();
}
function csvOfExp(list) { return [['ID', 'Date', 'Vendor', 'Total', 'GST', 'Category', 'T2125 line', 'Business %', 'Paid with', 'Note', 'Receipt', 'Status', 'Entered by', 'Reviewed by']].concat(list.map(e => [e.id, e.date, e.vendor, e.total, e.gst, e.category_label, e.t2125, e.business_pct, e.payment_method, e.note, e.receipt_url, e.status, e.entered_by, e.reviewed_by])); }

document.addEventListener('click', e => {
  if (!desk() || !C() || C().S.view !== 'books') return;
  const el = e.target.closest('[data-dk]'), bk = BK();
  if (el) {
    const a = el.dataset.dk, tab = el.dataset.tab; e.preventDefault();
    if (a === 'sort') { const cur = bk.sort[tab] || (tab === 'expenses' || tab === 'review' || tab === 'orders' ? { key: 'date', dir: 'desc' } : {}); bk.sort[tab] = { key: el.dataset.key, dir: cur.key === el.dataset.key && cur.dir === 'asc' ? 'desc' : 'asc' }; return rerender(); }
    if (a === 'clear') { const f = bk.dkf[tab]; f.q = ''; f.month = 'all'; f.cat = 'all'; if (tab !== 'review') f.status = 'all'; return rerender(); }
    if (a === 'close') { bk.panel = ''; return rerender(); }
    if (a === 'pn') { const i = bk.order.indexOf(bk.panel) + Number(el.dataset.dir); if (bk.order[i]) { bk.panel = bk.order[i]; rerender(); } return; }
    if (a === 'sel-clear') { bk.sel.clear(); return rerender(); }
    if (a === 'review-sel') { const ids = [...bk.sel]; bk.sel.clear(); if (!ids.length) return C().toast('Tick the ones you checked first.', true); return reviewIds(ids); }
    if (a === 'review-one') return reviewIds([el.dataset.id]);
    if (a === 'csv-exp') return B.download(`sydney-on-the-farm-${tab === 'review' ? 'to-review' : 'expenses'}-${D().year}.csv`, csvOfExp(sortRows(tab, filterExp(tab), EXP_COLS, { key: 'date', dir: 'desc' })));
    if (a === 'csv-hist') return B.download(`sydney-on-the-farm-edit-history-${D().year}.csv`, [['When', 'Who', 'What', 'Record', 'Field', 'Before', 'After']].concat((bk.history || []).map(h => [h.when, h.who, h.action, h.record, h.field, h.before, h.after])));
    return;
  }
  const tr = e.target.closest('tr[data-dk-row],tr[data-dk-inc]'); if (!tr || e.target.closest('input,select,a,button,label')) return;
  if (tr.dataset.dkRow) { bk.panel = bk.panel === tr.dataset.dkRow ? '' : tr.dataset.dkRow; return rerender(); }
  if (tr.dataset.dkInc) return B.incomeSheet(D().income.find(x => x.id === tr.dataset.dkInc));
});
document.addEventListener('input', e => {
  const el = e.target; if (!desk() || !C() || !el.dataset || el.dataset.dkIn !== 'q') return;
  const tab = el.dataset.tab; BK().dkf[tab].q = el.value; keepFocus(`[data-dk-in="q"][data-tab="${tab}"]`);
});
document.addEventListener('change', e => {
  const el = e.target; if (!desk() || !C() || !el.dataset || !el.dataset.dkIn) return;
  const k = el.dataset.dkIn, tab = el.dataset.tab, bk = BK();
  if (k === 'status' || k === 'month' || k === 'cat' || k === 'who' || k === 'action') { bk.dkf[tab][k] = el.value; return rerender(); }
  if (k === 'sel') { if (el.checked) bk.sel.add(el.dataset.id); else bk.sel.delete(el.dataset.id); return rerender(); }
  if (k === 'selall') { const ids = bk.order || []; if (el.checked) ids.forEach(i => bk.sel.add(i)); else ids.forEach(i => bk.sel.delete(i)); return rerender(); }
  if (k === 'cat1') return setCategory([el.dataset.id], el.value);
  if (k === 'bulkcat') { if (!el.value) return; const ids = [...bk.sel].filter(i => /^EX-/.test(i)); bk.sel.clear(); return setCategory(ids, el.value); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && desk() && C() && C().S.view === 'books' && BK().panel && !document.querySelector('#sheet:not([hidden])')) { BK().panel = ''; rerender(); } });
/* drop a receipt photo on the "choose a receipt" card */
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('[data-dk-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-dk-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('[data-dk-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) B.handleReceipt(f); });
