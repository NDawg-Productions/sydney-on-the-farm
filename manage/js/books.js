/* On the Farm Management: Books (bookkeeping). Expenses first: snap a receipt, check what was read, save.
 * Income comes from the orders (Square). Tara (Accountant) reviews, locks months and exports. */
import { compressImage } from './platform.js';
import * as DK from './books-desk.js';
let C = null;                       // shared helpers from app.js: S, api, O, icon, header, run, toast, openSheet, closeSheet, render, go, wide
export function init(ctx) { C = ctx; }
/* Own address for the accountant: /manage/books/ (a tiny page) sends her to /manage/?books, which opens straight on the books. Same sign-in. */
if (/[?&]books(=|&|$)/.test(location.search) && !location.hash) window.history.replaceState(null, '', location.pathname + '#/books');
export const desk = DK.desk;
export const railHtml = only => DK.railHtml(only);
window.matchMedia('(min-width:1024px)').addEventListener('change', () => { if (C && C.S.snap && C.S.view === 'books') C.render(); });
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => C.O.esc(s), ic = n => C.icon(n);
const money = n => n == null || !isFinite(n) ? '—' : (n < 0 ? '−$' : '$') + Math.abs(Number(n)).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mLabel = (ym, long) => { const [y, m] = String(ym).split('-'); return (long ? MONTHS_LONG : MONTHS)[+m - 1] + (long ? ' ' + y : ''); };
const day = ymd => C.O.fmtDay(ymd);
export const BK = { dkf: { expenses: { status: 'all', month: 'all', cat: 'all', q: '' }, review: { status: 'todo', month: 'all', cat: 'all', q: '' }, income: { q: '' }, history: { q: '', who: 'all', action: 'all' }, bank: { q: '' } }, sort: {}, panel: '', imgBusy: {}, lastSub: '', data: null, year: null, loading: false, at: 0, err: '', receipt: null, receiptUrl: '', img: {}, f: { status: 'all', month: 'all', cat: 'all' }, sel: new Set(), bankPrev: null, bankCsv: '', bankFilter: 'todo', history: null, prefill: null };
const D = () => BK.data, perms = () => (D() && D().perms) || (C.S.snap.me && C.S.snap.me.books) || {};
const cats = () => D().categories, cat = k => cats().find(c => c.key === k);
const roleName = r => ({ owner: 'Owner', admin: 'Admin', accountant: 'Accountant', kitchen: 'Kitchen' })[r] || r;
const statusPill = s => s === 'reviewed' ? `<span class="pill ok">${ic('check')} Reviewed</span>` : '<span class="pill bk-todo">Needs review</span>';
const meName = () => (C.S.snap.me && C.S.snap.me.user && C.S.snap.me.user.name) || '';

/* ---------- nav for Tara (books only) ---------- */
export function booksOnly() { return !!(C && C.S.snap && C.S.snap.books_only); }
export const BOOKS_NAV = [['books', 'Home', 'books'], ['books/review', 'To review', 'check'], ['books/expenses', 'Expenses', 'receipt'], ['books/income', 'Income', 'sales'], ['books/reports', 'Reports', 'chart'], ['books/yearend', 'Year-end', 'print'], ['books/mileage', 'Mileage', 'car'], ['books/bank', 'Bank statement', 'bank'], ['books/history', 'History', 'history'], ['books/settings', 'Settings', 'menu']];
export const BOOKS_TABS = [['books', 'Home', 'books'], ['books/review', 'Review', 'check'], ['books/expenses', 'Expenses', 'receipt'], ['books/reports', 'Reports', 'chart'], ['books/settings', 'More', 'more']];
export function currentPath() { return C.S.view + (C.S.arg ? '/' + C.S.arg.split('/')[0] : ''); }

/* ---------- data ---------- */
async function load(force) {
  if (BK.loading) return; const want = BK.year || Number((C.S.snap.today || '').slice(0, 4)) || new Date().getFullYear();
  if (!force && D() && D().year === want && Date.now() - BK.at < 60000) return;
  BK.loading = true;
  try { const r = await C.api.call('booksData', { year: want }); BK.data = r.result; BK.year = r.result.year; BK.at = Date.now(); BK.err = ''; }
  catch (e) { BK.err = e.code === 'network' ? 'No connection. The books need the internet.' : e.message; if (e.code === 'unauthorized') { BK.loading = false; return location.reload(); } }
  BK.loading = false; if (C.S.view === 'books') C.render();
}
function took(r) { if (r && r.result && r.result.books) { BK.data = r.result.books; BK.at = Date.now(); } return r; }
async function act(op, args, okMsg) {
  try { const r = took(await C.api.call(op, Object.assign({ year: BK.year }, args))); C.closeSheet(); C.render(); C.toast((r && r.message) || okMsg || 'Saved.'); return r; }
  catch (e) { C.toast(e.message, true); return null; }
}

/* ---------- router ---------- */
export function vBooks() {
  if (C.S.snap.me && C.S.snap.me.books && !C.S.snap.me.books.view) return C.header('Books') + '<div class="empty"><p>Your code does not include the books.</p></div>';
  if (!D() || D().year !== (BK.year || D().year)) { load(); if (!D()) return C.header('Books') + (BK.err ? `<div class="note warn">${esc(BK.err)}</div><button class="btn" data-bk="reload">Try again</button>` : '<div class="empty"><div class="spinner" aria-hidden="true"></div><p>Opening the books…</p></div>'); }
  else load();
  const [sub, id] = (C.S.arg || '').split('/');
  if (BK.lastSub !== (sub || '')) { BK.lastSub = sub || ''; BK.panel = ''; }
  if (desk()) { const h = DK.view(sub || '', id); if (h != null) return h + (BK.err ? `<p class="note warn">${esc(BK.err)}</p>` : ''); }
  const v = { '': home, review: review, expenses: expenses, expense: () => expenseDetail(id), new: newExpense, income: income, bank: bank, mileage: mileage, reports: reports, yearend: yearEnd, history: history, settings: settings }[sub || ''] || home;
  return v() + (BK.err ? `<p class="note warn">${esc(BK.err)}</p>` : '');
}
const back = () => C.wide() ? '' : '#/books';
const yearPicker = () => `<label class="bk-year"><span class="sr">Year</span><select data-bk-change="year">${D().years.map(y => `<option ${+y === D().year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
const snapBtn = (label = 'Snap a receipt') => `<label class="btn primary big filebtn bk-snap">${ic('camera')} ${label}<input type="file" accept="image/*,application/pdf" capture="environment" data-bk-file="receipt" class="sr"></label>`;

/* ---------- home ---------- */
function home() {
  const d = D(), r = d.report, p = perms(), thisM = d.today.slice(0, 7), mi = d.year === +d.today.slice(0, 4) ? +thisM.slice(5) - 1 : 11, m = r.months[mi];
  const todo = d.expenses.filter(e => e.status !== 'reviewed').length + d.income.filter(x => x.status !== 'reviewed').length;
  const intro = p.review ? `<p class="script">Hi ${esc(String(meName()).split(' ')[0])}, here are Sydney’s books</p>` : '<p class="script">receipts, sales &amp; profit</p>';
  const tiles = r.months.map(x => `<a class="bk-month ${x.locked ? 'locked' : ''} ${x.income || x.expenses ? '' : 'quiet'}" href="#/books/expenses" data-bk="month" data-month="${x.month}">
      <b>${mLabel(x.month)}${x.locked ? ' ' + ic('lock') : ''}</b><span>In ${money(x.income)}</span><span>Out ${money(x.expenses + x.square_fees)}</span><strong class="${x.net < 0 ? 'neg' : ''}">${money(x.net)}</strong>${x.needs_review ? `<em>${x.needs_review} to review</em>` : ''}</a>`).join('');
  return C.header('Books', d.year + (p.review ? ' · ' + roleName(d.role) + ' view' : ''), { tools: yearPicker() }) + intro + `
  ${p.enter && !p.review ? `<section class="card bk-hero">${snapBtn()}<div class="actionsbar"><a class="btn" href="#/books/new">Add without a photo</a><button class="btn" data-bk="add-income">Cash or market sale</button></div>
    <p class="small muted">Take the photo flat and in good light. It is read for you, then you check it.</p></section>` : ''}
  ${p.review ? `<a class="statusline ${todo ? 'warn' : 'ok'}" href="#/books/review"><b>${todo ? todo + ' to review' : 'All caught up'}</b><span class="muted small">${todo ? 'Expenses and cash sales Sydney added' : 'Nothing waiting'}</span><span class="btn small-btn">${todo ? 'Review' : 'Open'}</span></a>` : ''}
  <h2 class="bk-h">${d.year === +d.today.slice(0, 4) ? 'This month · ' + mLabel(m.month, true) : 'Year ' + d.year}</h2>
  <div class="summary-row bk-sum"><div><b>${money(m.income)}</b><span>sales</span></div><div><b>${money(m.square_fees)}</b><span>Square fees</span></div><div><b>${money(m.expenses)}</b><span>expenses</span></div><div class="${m.net < 0 ? 'alert' : ''}"><b>${money(m.net)}</b><span>profit</span></div></div>
  <div class="summary-row bk-sum"><div><b>${money(r.ytd.income)}</b><span>sales so far</span></div><div><b>${money(r.ytd.square_fees)}</b><span>fees so far</span></div><div><b>${money(r.ytd.expenses)}</b><span>expenses so far</span></div><div class="${r.ytd.net < 0 ? 'alert' : ''}"><b>${money(r.ytd.net)}</b><span>profit so far</span></div></div>
  ${r.fees.unknown ? `<p class="small muted">${r.fees.unknown} Square payment${r.fees.unknown > 1 ? 's are' : ' is'} still waiting for Square to report the fee.</p>` : ''}
  <h2 class="bk-h">Months</h2><div class="bk-months">${tiles}</div>
  ${!p.review ? `<section class="card"><h2>Latest expenses</h2>${expRows(d.expenses.slice(0, 6))}<a class="linkbtn" href="#/books/expenses">All expenses</a></section>` : ''}
  <nav class="morelist bk-links" aria-label="Books sections">${[['books/expenses', 'Expenses', 'receipt', d.expenses.length + ' this year'], ['books/income', 'Income from orders', 'sales', 'Square and cash'], ['books/reports', 'Reports', 'chart', 'Monthly, by category, GST'], ['books/yearend', 'Year-end summary', 'print', 'Laid out like CRA form T2125'], ['books/mileage', 'Mileage log', 'car', 'Business kilometres'], ['books/bank', 'Bank statement (optional)', 'bank', 'Catch expenses with no receipt']].concat(p.review ? [['books/history', 'Edit history', 'history', 'Who changed what'], ['books/settings', 'Settings', 'menu', 'GST, the Books sheet']] : [])
    .map(([h, t, i, s]) => `<a class="row" href="#/${h}">${ic(i)}<span><b>${t}</b><small>${s}</small></span>${ic('next')}</a>`).join('')}</nav>`;
}
function expRows(list, selectable) {
  if (!list.length) return '<p class="muted small">Nothing yet.</p>';
  return `<ul class="rows">${list.map(e => `<li class="bk-erow">${selectable ? `<label class="check bk-sel"><input type="checkbox" data-bk-sel="${esc(e.id)}" ${BK.sel.has(e.id) ? 'checked' : ''}><span class="box">${ic('check')}</span><span class="sr">Select</span></label>` : ''}
    <a class="row" href="#/books/expense/${esc(e.id)}"><span><b>${esc(e.vendor)}</b><small>${esc(day(e.date))} · ${esc(e.category_label)}${e.has_receipt ? '' : ' · <span class="warn-text">no receipt</span>'}${e.business_pct < 100 ? ' · ' + e.business_pct + '% business' : ''}</small></span>
    <span class="amt">${money(e.total)} ${statusPill(e.status)}</span></a></li>`).join('')}</ul>`;
}

/* ---------- review queue (Accountant) ---------- */
function review() {
  const d = D(), ex = d.expenses.filter(e => e.status !== 'reviewed'), inc = d.income.filter(x => x.status !== 'reviewed');
  return C.header('To review', ex.length + inc.length + ' waiting', { back: back(), tools: yearPicker() }) + `
  ${perms().review ? '' : '<p class="note">Tara reviews these. You can still change an entry until it is reviewed.</p>'}
  <section class="card"><h2>Expenses</h2>${expRows(ex, perms().review)}
  ${perms().review && ex.length ? `<div class="actionsbar"><button class="btn small-btn" data-bk="sel-all" data-ids="${esc(ex.map(e => e.id).join(','))}">Select all</button><button class="btn primary" data-bk="review-sel">${ic('check')} Mark selected reviewed</button></div>` : ''}</section>
  <section class="card"><h2>Cash and market sales</h2>${incRows(inc)}</section>`;
}
function incRows(list) {
  if (!list.length) return '<p class="muted small">Nothing here.</p>';
  return `<ul class="rows">${list.map(x => `<li><button class="row bk-rowbtn" data-bk="edit-income" data-id="${esc(x.id)}"><span><b>${esc(x.description)}</b><small>${esc(day(x.date))} · ${esc(x.method)}${x.kind === 'other' ? ' · other income' : ''} · by ${esc(x.entered_by)}</small></span><span class="amt">${money(x.amount)} ${statusPill(x.status)}</span></button></li>`).join('')}</ul>`;
}

/* ---------- expenses list ---------- */
function filtered() {
  const f = BK.f; return D().expenses.filter(e => (f.status === 'all' || (f.status === 'todo' ? e.status !== 'reviewed' : f.status === 'reviewed' ? e.status === 'reviewed' : !e.has_receipt)) && (f.month === 'all' || e.date.slice(0, 7) === f.month) && (f.cat === 'all' || e.category === f.cat));
}
function expenses() {
  const d = D(), list = filtered(), f = BK.f, total = list.reduce((n, e) => n + e.total, 0);
  return C.header('Expenses', list.length + ' · ' + money(total), { back: back(), tools: yearPicker() }) + `
  ${perms().enter ? `<div class="actionsbar">${snapBtn('Snap a receipt')}<a class="btn" href="#/books/new">Add without a photo</a></div>` : ''}
  <div class="filters"><div class="chips scroll" role="group" aria-label="Status">${[['all', 'All'], ['todo', 'Needs review'], ['reviewed', 'Reviewed'], ['noreceipt', 'No receipt']].map(([k, t]) => `<button class="chip ${f.status === k ? 'on' : ''}" data-bk="fstatus" data-v="${k}">${t}</button>`).join('')}</div>
  <div class="row2"><label class="field"><span>Month</span><select data-bk-change="fmonth"><option value="all">All of ${d.year}</option>${d.report.months.map(m => `<option value="${m.month}" ${f.month === m.month ? 'selected' : ''}>${mLabel(m.month, true)}${m.locked ? ' (locked)' : ''}</option>`).join('')}</select></label>
  <label class="field"><span>Category</span><select data-bk-change="fcat"><option value="all">All categories</option>${cats().map(c => `<option value="${c.key}" ${f.cat === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label></div></div>
  <section class="card">${expRows(list, perms().review)}
  ${perms().review && list.length ? `<div class="actionsbar"><button class="btn small-btn" data-bk="sel-all" data-ids="${esc(list.filter(e => e.status !== 'reviewed').map(e => e.id).join(','))}">Select all to review</button><button class="btn primary" data-bk="review-sel">${ic('check')} Mark selected reviewed</button></div>` : ''}</section>
  <div class="actionsbar"><button class="btn" data-bk="csv" data-what="expenses">${ic('download')} Download CSV</button></div>`;
}

/* ---------- expense form (new + detail) ---------- */
function expenseForm(e, opts = {}) {
  const d = D(), p = perms(), locked = e.date && d.months[e.date.slice(0, 7)] && d.months[e.date.slice(0, 7)].locked;
  const canEdit = !locked && (p.review || (p.enter && e.status !== 'reviewed'));
  const dis = canEdit ? '' : 'disabled', c = cat(e.category) || null;
  return `<form data-pform="bk" data-bkform="expense" class="stack card" data-id="${esc(e.id || '')}">
    ${locked ? `<p class="note warn">${ic('lock')} ${mLabel(e.date.slice(0, 7), true)} is locked${p.review ? '. Unlock it in Reports to make changes.' : '. Ask Tara to unlock it.'}</p>` : ''}
    ${!canEdit && !locked ? '<p class="note">Reviewed by ' + esc(e.reviewed_by) + '. Only Tara can change it now.</p>' : ''}
    ${opts.found ? `<p class="note">${ic('check')} Read from the receipt: ${esc(opts.found)}. Please check each one.</p>` : ''}
    <div class="row2"><label class="field"><span>Date on the receipt</span><input name="date" type="date" required value="${esc(e.date || '')}" max="${esc(d.today)}" ${dis}></label>
    <label class="field"><span>Store / who you paid</span><input name="vendor" required maxlength="80" value="${esc(e.vendor || '')}" autocomplete="off" ${dis}></label></div>
    <div class="row2"><label class="field"><span>Total paid (with tax)</span><input name="total" required inputmode="decimal" value="${e.total != null ? esc(Number(e.total).toFixed(2)) : ''}" placeholder="0.00" ${dis}></label>
    <label class="field"><span>GST on the receipt</span><input name="gst" inputmode="decimal" value="${e.gst != null ? esc(Number(e.gst).toFixed(2)) : ''}" placeholder="0.00" ${dis}></label></div>
    <label class="field"><span>Category</span><select name="category" required data-bk-change="cathint" ${dis}><option value="">Pick one…</option>${cats().map(x => `<option value="${x.key}" ${e.category === x.key ? 'selected' : ''}>${esc(x.label)}${x.line ? ' · line ' + x.line : ''}</option>`).join('')}</select>
      <small class="muted bk-hint" id="cathint">${c ? esc(c.hint) : 'The T2125 line is filled in from the category.'}</small></label>
    <div class="row2"><label class="field"><span>Paid with</span><select name="payment_method" ${dis}><option value=""></option>${d.pay_methods.map(m => `<option ${e.payment_method === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="field"><span>Business use %</span><input name="business_pct" type="number" min="0" max="100" step="1" inputmode="numeric" value="${esc(e.business_pct == null ? 100 : e.business_pct)}" ${dis}></label></div>
    <label class="field"><span>Note (optional)</span><input name="note" maxlength="300" value="${esc(e.note || '')}" placeholder="What it was for" ${dis}></label>
    ${p.review && e.id ? `<label class="toggle big"><input type="checkbox" name="reviewed" ${e.status === 'reviewed' ? 'checked' : ''} ${locked ? 'disabled' : ''}><span></span> Reviewed</label>` : ''}
    <p class="err" id="bk-err" role="alert"></p>
    ${canEdit ? `<div class="savebar"><button class="btn primary big" type="submit">${e.id ? 'Save changes' : 'Save expense'}</button></div>` : ''}
  </form>`;
}
function newExpense() {
  const rc = BK.receipt, pre = BK.prefill || {}, d = D();
  const e = rc ? { date: rc.parsed.date || d.today, vendor: rc.parsed.vendor, total: rc.parsed.total, gst: rc.parsed.gst, category: rc.parsed.category, business_pct: 100 } : Object.assign({ date: d.today, business_pct: 100 }, pre);
  return C.header(rc ? 'Check the receipt' : 'Add an expense', rc ? 'Saved privately. Check what was read.' : (pre.bank_id ? 'From the bank statement (no receipt)' : 'No photo'), { back: '#/books' }) + `
  <div class="bk-split">${rc ? `<figure class="card bk-receipt">${BK.receiptUrl ? `<img src="${esc(BK.receiptUrl)}" alt="The receipt photo">` : `<p class="muted">PDF receipt saved.</p>`}${rc.warning ? `<figcaption class="note warn">${esc(rc.warning)}</figcaption>` : ''}</figure>` : ''}
  ${expenseForm(e, { found: rc && rc.parsed.found.length ? rc.parsed.found.join(', ') : '' })}</div>`;
}
function expenseDetail(id) {
  const e = D().expenses.find(x => x.id === id); if (!e) return C.header('Expense', '', { back: '#/books/expenses' }) + '<div class="empty"><p>That expense is not in ' + D().year + '.</p></div>';
  const img = BK.img[id], p = perms(), locked = D().months[e.date.slice(0, 7)] && D().months[e.date.slice(0, 7)].locked;
  return C.header(esc(e.vendor), esc(day(e.date)) + ' · ' + money(e.total), { back: '#/books/expenses' }) + `
  <div class="bk-split"><figure class="card bk-receipt">${e.has_receipt ? (img ? `<img src="${esc(img)}" alt="Receipt from ${esc(e.vendor)}">` : `<button class="btn" data-bk="show-receipt" data-id="${esc(e.id)}">${ic('receipt')} Show the receipt</button>`) : '<p class="muted">No receipt photo.' + (e.bank_id ? ' Matched to a bank line.' : '') + '</p>'}
    <figcaption class="small muted">Added by ${esc(e.entered_by)} ${esc(e.entered_at)}${e.reviewed_by ? ' · reviewed by ' + esc(e.reviewed_by) + ' ' + esc(e.reviewed_at) : ''}${e.ocr ? ' · auto-read: ' + esc(e.ocr) : ''}</figcaption>
    ${p.review && e.receipt_url ? `<a class="small" href="${esc(e.receipt_url)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</figure>
  <div>${expenseForm(e)}
  ${!locked && (p.review || e.status !== 'reviewed') && p.enter ? `<button class="btn danger" data-bk="del-expense" data-id="${esc(e.id)}">Delete this expense…</button>` : ''}
  ${p.review ? `<section class="card"><h2>${ic('history')} Changes</h2><div id="bk-rec-hist"><button class="linkbtn" data-bk="rec-history" data-id="${esc(e.id)}">Show who changed what</button></div></section>` : ''}</div></div>`;
}

/* ---------- income ---------- */
function income() {
  const d = D(), r = d.report, p = perms();
  const rows = r.months.filter(m => m.orders || m.manual_sales || m.other_income || m.square_fees);
  return C.header('Income', 'Orders paid + cash sales · ' + d.year, { back: back(), tools: yearPicker() }) + `
  <p class="note">Orders count automatically when they are marked Paid. Square fees and take-home come from the order Sheet (read from Square, never guessed). Only add sales here that are <b>not</b> orders, like cash at a market.</p>
  <section class="card"><h2>By month</h2><table class="sales bk-table"><thead><tr><th>Month</th><th>Orders</th><th>Paid</th><th>Square fees</th><th class="wide-only">Take-home</th><th>Cash sales</th></tr></thead><tbody>
  ${rows.map(m => `<tr><td>${mLabel(m.month)}</td><td>${m.orders_count}</td><td>${money(m.orders)}</td><td>${money(m.square_fees)}</td><td class="wide-only">${money(m.orders - m.square_fees)}</td><td>${money(m.manual_sales + m.other_income)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No income yet this year.</td></tr>'}
  </tbody><tfoot><tr><th>Year</th><th>${d.orders.length}</th><th>${money(r.ytd.orders)}</th><th>${money(r.ytd.square_fees)}</th><th class="wide-only">${money(r.ytd.orders - r.ytd.square_fees)}</th><th>${money(r.ytd.manual_sales + r.ytd.other_income)}</th></tr></tfoot></table>
  ${r.fees.unknown ? `<p class="small muted">${r.fees.unknown} Square payment(s) still waiting for the fee from Square.</p>` : ''}</section>
  <section class="card"><h2>Cash and market sales</h2>${incRows(d.income)}${p.enter ? '<button class="btn" data-bk="add-income">' + ic('plus') + ' Add a cash or market sale</button>' : ''}</section>
  <details class="card"><summary><b>Paid orders this year (${d.orders.length})</b></summary><table class="sales bk-table"><thead><tr><th>Date</th><th>Order</th><th>Paid by</th><th>Amount</th><th>Fee</th></tr></thead><tbody>
  ${d.orders.slice().reverse().map(o => `<tr><td>${esc(day(o.date))}</td><td class="mono small">${esc(o.order_id)}</td><td>${esc(o.method)}</td><td>${money(o.amount)}</td><td>${o.fee != null ? money(o.fee) : (/square/i.test(o.method) ? '<span class="muted" title="' + esc(o.fee_note || 'Waiting for Square') + '">waiting</span>' : '—')}</td></tr>`).join('')}</tbody></table></details>
  <div class="actionsbar"><button class="btn" data-bk="csv" data-what="income">${ic('download')} Download CSV</button></div>`;
}
function incomeSheet(x) {
  const d = D(), p = perms(), locked = x && d.months[x.date.slice(0, 7)] && d.months[x.date.slice(0, 7)].locked, canEdit = !locked && (!x || p.review || x.status !== 'reviewed');
  const dis = canEdit ? '' : 'disabled';
  C.openSheet(x ? 'Cash or market sale' : 'Add a cash or market sale', `
    <p class="small muted">Not for orders: those are counted when they are marked Paid.</p>
    <div class="row2"><label class="field"><span>Date</span><input name="date" type="date" required value="${esc(x ? x.date : d.today)}" max="${esc(d.today)}" ${dis}></label>
    <label class="field"><span>Amount</span><input name="amount" required inputmode="decimal" value="${x ? esc(x.amount.toFixed(2)) : ''}" placeholder="0.00" ${dis}></label></div>
    <label class="field"><span>What</span><input name="description" required maxlength="120" value="${esc(x ? x.description : '')}" placeholder="Devon market, cash sales" ${dis}></label>
    <div class="row2"><label class="field"><span>Paid by</span><select name="method" ${dis}>${d.income_methods.map(m => `<option ${x && x.method === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="field"><span>Kind</span><select name="kind" ${dis}><option value="sale">Sale of baking</option><option value="other" ${x && x.kind === 'other' ? 'selected' : ''}>Other income</option></select></label></div>
    <label class="field"><span>GST collected</span><input name="gst" inputmode="decimal" value="${x ? esc(x.gst.toFixed(2)) : ''}" placeholder="0.00 (only if registered for GST)" ${dis}></label>
    <label class="field"><span>Note</span><input name="note" maxlength="300" value="${esc(x ? x.note : '')}" ${dis}></label>
    ${p.review && x ? `<label class="toggle"><input type="checkbox" name="reviewed" ${x.status === 'reviewed' ? 'checked' : ''} ${locked ? 'disabled' : ''}><span></span> Reviewed</label>` : ''}
    ${locked ? '<p class="note warn">That month is locked.</p>' : ''}
    ${canEdit ? '<button class="btn primary big" type="submit">Save</button>' : ''}
    ${x && canEdit ? `<button class="btn danger" type="button" data-bk="del-income" data-id="${esc(x.id)}">Delete</button>` : ''}`,
    async f => { await act('booksSaveIncome', { id: x ? x.id : '', date: f.date.value, amount: f.amount.value, description: f.description.value, method: f.method.value, kind: f.kind.value, gst: f.gst.value, note: f.note.value, status: f.reviewed ? (f.reviewed.checked ? 'reviewed' : 'needs review') : undefined }); });
}

/* ---------- bank (optional) ---------- */
const COLS = [['date', 'Date'], ['description', 'Description'], ['description2', 'More description'], ['amount', 'Amount (one column)'], ['debit', 'Money out'], ['credit', 'Money in'], ['balance', 'Balance']];
function bankImport() { const pv = BK.bankPrev; return perms().enter ? `<section class="card"><label class="btn filebtn">${ic('bank')} Choose a CSV file<input type="file" accept=".csv,text/csv,text/plain" data-bk-file="csv" class="sr"></label>
  ${pv ? `<form data-pform="bk" data-bkform="bankimport" class="stack bk-map"><h3>Which column is which?${pv.remembered ? ' <span class="pill ok">remembered</span>' : ''}</h3>
    <div class="bk-mapgrid">${COLS.map(([k, t]) => `<label class="field"><span>${t}</span><select name="m_${k}"><option value="-1">(none)</option>${pv.headers.map((h, i) => `<option value="${i}" ${pv.mapping[k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}
    <label class="field"><span>Dates look like</span><select name="date_format">${[['auto', 'Work it out'], ['ymd', '2026-12-31'], ['mdy', '12/31/2026 (month first)'], ['dmy', '31/12/2026 (day first)']].map(([k, t]) => `<option value="${k}" ${pv.mapping.date_format === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field"><span>One amount column: money out is</span><select name="amount_sign"><option value="neg_out">negative (−25.00)</option><option value="pos_out" ${pv.mapping.amount_sign === 'pos_out' ? 'selected' : ''}>positive</option></select></label>
    <label class="field"><span>Account name (optional)</span><input name="account" maxlength="40" placeholder="Chequing"></label></div>
    <table class="sales bk-table"><thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead><tbody>${pv.preview.map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.description)}</td><td class="${l.amount < 0 ? '' : 'ok-text'}">${money(l.amount)}</td></tr>`).join('')}</tbody></table>
    <p class="small muted">${pv.count} line(s) read${pv.skipped ? ', ' + pv.skipped + ' skipped (no date or amount)' : ''}. Lines already imported are skipped.</p>
    <div class="actionsbar"><button class="btn primary" type="submit">Import ${pv.count} lines</button><button class="btn" type="button" data-bk="bank-recheck">Check again with these columns</button><button class="linkbtn" type="button" data-bk="bank-cancel">Cancel</button></div></form>` : ''}</section>` : ''; }
function bank() {
  const d = D(), pv = BK.bankPrev, list = d.bank.filter(b => BK.bankFilter === 'all' || b.status === 'unmatched').slice().sort((a, b) => a.date < b.date ? 1 : -1);
  return C.header('Bank CSV', 'Optional · money out with no receipt', { back: back(), tools: yearPicker() }) + `
  <p class="note">Income already comes from Square, so this is only for spotting money that went out without a receipt. Download a CSV from online banking, then choose it here. Nothing connects to the bank.</p>
  ${bankImport()}
  <div class="chips" role="group"><button class="chip ${BK.bankFilter === 'todo' ? 'on' : ''}" data-bk="bankf" data-v="todo">Money out, not matched (${d.bank.filter(b => b.status === 'unmatched').length})</button><button class="chip ${BK.bankFilter === 'all' ? 'on' : ''}" data-bk="bankf" data-v="all">All lines (${d.bank.length})</button></div>
  <ul class="rows card bk-bank">${list.map(b => { const sug = d.bank_suggestions[b.id] || []; return `<li class="bk-bline"><div class="row"><span><b>${esc(b.description || '(no description)')}</b><small>${esc(day(b.date))}${b.account ? ' · ' + esc(b.account) : ''} · ${esc(b.status)}${b.expense_id ? ' · <a href="#/books/expense/' + esc(b.expense_id) + '">expense</a>' : ''}</small></span><span class="amt ${b.amount >= 0 ? 'ok-text' : ''}">${money(b.amount)}</span></div>
    ${b.status === 'unmatched' && perms().enter ? `<div class="actionsbar">${sug.map(s => `<button class="btn small-btn primary" data-bk="bank-match" data-id="${esc(b.id)}" data-exp="${esc(s.id)}">${ic('check')} It’s ${esc(s.vendor)}, ${esc(day(s.date))}</button>`).join('')}
      <button class="btn small-btn" data-bk="bank-make" data-id="${esc(b.id)}">Make an expense (no receipt)</button><button class="btn small-btn" data-bk="bank-set" data-id="${esc(b.id)}" data-v="personal">Personal</button></div>` : ''}
    ${b.status === 'personal' && perms().enter ? `<div class="actionsbar"><button class="linkbtn" data-bk="bank-set" data-id="${esc(b.id)}" data-v="unmatched">Undo personal</button></div>` : ''}</li>`; }).join('') || '<li class="muted small">Nothing to look at.</li>'}</ul>`;
}

/* ---------- mileage ---------- */
function mileage() {
  const d = D(), km = d.trips.reduce((n, t) => n + t.km, 0);
  return C.header('Mileage log', Math.round(km * 10) / 10 + ' km in ' + d.year, { back: back(), tools: yearPicker() }) + `
  <p class="note">CRA asks for each business trip: date, where, why and kilometres, plus the odometer at the start and end of the year. Fuel and car costs go in Expenses as “Vehicle”.</p>
  ${perms().enter ? `<form data-pform="bk" data-bkform="trip" class="card stack"><div class="row2"><label class="field"><span>Date</span><input name="date" type="date" required value="${esc(d.today)}" max="${esc(d.today)}"></label><label class="field"><span>Kilometres</span><input name="km" required inputmode="decimal" placeholder="34"></label></div>
    <label class="field"><span>Purpose</span><input name="purpose" required maxlength="120" placeholder="Thursday pickups: Spruce Grove + Devon"></label><label class="field"><span>From / to (optional)</span><input name="from_to" maxlength="120" placeholder="Farm → Tri Leisure Centre → Devon rink → farm"></label>
    <button class="btn primary" type="submit">Add trip</button></form>` : ''}
  <section class="card"><ul class="rows">${d.trips.slice().sort((a, b) => a.date < b.date ? 1 : -1).map(t => `<li class="row"><span><b>${esc(t.purpose)}</b><small>${esc(day(t.date))}${t.from_to ? ' · ' + esc(t.from_to) : ''} · ${esc(t.entered_by)}</small></span><span class="amt">${t.km} km ${perms().enter ? `<button class="iconbtn" data-bk="del-trip" data-id="${esc(t.id)}" aria-label="Delete trip">${ic('x')}</button>` : ''}</span></li>`).join('') || '<li class="muted small">No trips yet.</li>'}</ul></section>
  <div class="actionsbar"><button class="btn" data-bk="csv" data-what="mileage">${ic('download')} Download CSV</button></div>`;
}

/* ---------- reports ---------- */
function reports() {
  const d = D(), r = d.report, p = perms(), byCat = Object.entries(r.ytd.by_category).sort((a, b) => b[1] - a[1]);
  return C.header('Reports', d.year + ' · cash basis (when paid)', { back: back(), tools: yearPicker() }) + `
  <section class="card"><h2>Month by month</h2><div class="bk-scroll"><table class="sales bk-table"><thead><tr><th>Month</th><th>Sales</th><th>Square fees</th><th>Expenses</th><th>Profit</th><th class="wide-only">GST paid</th>${p.review ? '<th>Lock</th>' : ''}</tr></thead><tbody>
  ${r.months.map(m => `<tr class="${m.locked ? 'locked' : ''}"><td>${mLabel(m.month)}${m.needs_review ? ` <span class="pill bk-todo">${m.needs_review}</span>` : ''}</td><td>${money(m.income)}</td><td>${money(m.square_fees)}</td><td>${money(m.expenses)}</td><td class="${m.net < 0 ? 'warn-text' : ''}"><b>${money(m.net)}</b></td><td class="wide-only">${money(m.gst_paid)}</td>
    ${p.review ? `<td><button class="chip ${m.locked ? 'on' : ''}" data-bk="lock" data-month="${m.month}" data-locked="${m.locked ? 1 : 0}" aria-label="${m.locked ? 'Unlock' : 'Lock'} ${mLabel(m.month, true)}">${ic('lock')} ${m.locked ? 'Locked' : 'Lock'}</button></td>` : ''}</tr>`).join('')}
  </tbody><tfoot><tr><th>Year to date</th><th>${money(r.ytd.income)}</th><th>${money(r.ytd.square_fees)}</th><th>${money(r.ytd.expenses)}</th><th>${money(r.ytd.net)}</th><th class="wide-only">${money(r.ytd.gst_paid)}</th>${p.review ? '<th></th>' : ''}</tr></tfoot></table></div>
  <p class="small muted">Profit = sales − Square fees − expenses (business part; meals at 50%). Home costs and big equipment are shown separately on the year-end summary because they follow their own rules. ${p.review ? 'Locking a month stops anyone changing it until you unlock it.' : ''}</p></section>
  <section class="card"><h2>Expenses by category</h2><table class="sales bk-table"><thead><tr><th>Category</th><th>T2125 line</th><th>Amount</th></tr></thead><tbody>
  ${byCat.map(([k, v]) => { const c = cat(k); return `<tr><td>${esc(c ? c.label : k)}</td><td>${esc(c && c.line ? c.line : '')}</td><td>${money(v)}</td></tr>`; }).join('') || '<tr><td colspan="3" class="muted">No expenses yet.</td></tr>'}
  ${r.ytd.square_fees ? `<tr><td>Square fees (from orders)</td><td>8710</td><td>${money(r.ytd.square_fees)}</td></tr>` : ''}</tbody></table></section>
  <section class="card"><h2>GST</h2><div class="summary-row bk-sum two"><div><b>${money(r.ytd.gst_collected)}</b><span>collected</span></div><div><b>${money(r.ytd.gst_paid)}</b><span>paid on expenses</span></div></div>
  <p class="small muted">${r.gst_registered ? 'Set as registered for GST: the GST on expenses is taken off each expense (it is claimed back on the GST return).' : 'Set as not registered for GST (a “small supplier”). GST paid is part of each expense’s cost and cannot be claimed back. Orders do not record GST.'} Verify with CRA: <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/when-register-charge.html" target="_blank" rel="noopener">the $30,000 small-supplier rule</a>.</p></section>
  <div class="actionsbar"><a class="btn primary" href="#/books/yearend">${ic('print')} Year-end summary</a><button class="btn" data-bk="csv" data-what="months">${ic('download')} Monthly CSV</button></div>`;
}

/* ---------- year-end (printable, laid out around T2125) ---------- */
function yearEnd() {
  const d = D(), r = d.report, t = r.t2125, p = perms(), L = (line, name, amt, note) => `<tr><td class="mono">${line}</td><td>${esc(name)}${note ? `<small>${esc(note)}</small>` : ''}</td><td class="num">${amt == null ? '<span class="muted">—</span>' : money(amt)}</td></tr>`;
  return C.header('Year-end summary', String(d.year), { back: back(), tools: `${yearPicker()}<button class="iconbtn" data-bk="print" aria-label="Print">${ic('print')}</button>` }) + `
  <article class="card bk-ye">
    <header class="bk-ye-h"><img src="icons/badge.svg" alt="" width="56" height="56"><div><h2>Sydney on the Farm · ${d.year}</h2><p class="small">Year-end summary laid out around CRA form <b>T2125</b>, Statement of Business or Professional Activities (2025 form lines). Made ${esc(new Date().toLocaleDateString('en-CA'))} from On the Farm Management.</p></div></header>
    ${r.ytd.needs_review ? `<p class="note warn">${r.ytd.needs_review} entr${r.ytd.needs_review > 1 ? 'ies are' : 'y is'} not reviewed yet.</p>` : ''}
    <div class="bk-ye-grid"><section class="bk-ye-s inc"><h3>Part 3C · Income</h3><table class="bk-t"><tbody>
      ${L('8000', 'Adjusted gross sales', t.l8000, 'Paid orders ' + money(r.ytd.orders) + ' + cash/market sales ' + money(r.ytd.manual_sales) + (r.gst_registered ? ', less GST collected' : ''))}
      ${L('8230', 'Other income', t.l8230)}${L('8299', 'Gross business or professional income', t.l8299)}</tbody></table></section>
    <section class="bk-ye-s cogs"><h3>Part 3D · Cost of goods sold</h3><table class="bk-t"><tbody>
      ${L('8300', 'Opening inventory', null, 'Not tracked: the accountant decides')}${L('8320', 'Purchases during the year (net of returns, allowances, and discounts)', t.l8320, 'Ingredients + packaging')}
      ${L('8500', 'Closing inventory', null, 'Not tracked')}${L('8518', 'Cost of goods sold', t.l8518)}${L('8519', 'Gross profit (or loss)', t.l8519)}</tbody></table></section>
    <section class="bk-ye-s exp"><h3>Part 4 · Expenses (business part only)</h3><table class="bk-t"><tbody>
      ${t.part4.filter(x => x.amount).map(x => L(x.line, x.name, x.amount, x.line === '8710' && t.square_fees_in_8710 ? 'Includes Square fees ' + money(t.square_fees_in_8710) : x.line === '8523' ? '50% of ' + money(t.meals_full) : x.line === '9281' ? 'Business part only · ' + t.mileage_km + ' km in the mileage log (Chart A)' : '')).join('') || '<tr><td colspan="3" class="muted">No expenses.</td></tr>'}
      ${L('9368', 'Total expenses', t.l9368)}<tr class="bk-total"><td class="mono">9369</td><td><b>Net income (loss) before adjustments</b></td><td class="num"><b>${money(t.l9369)}</b></td></tr></tbody></table></section>
    <section class="bk-ye-s acct"><h3>For the accountant (not in the total above)</h3><table class="bk-t"><tbody>
      ${L('9936', 'Capital cost allowance (CCA): equipment bought', t.l9936_items.reduce((n, x) => n + x.amount, 0), t.l9936_items.map(x => x.vendor + ' ' + x.date + ' ' + money(x.amount)).join('; ') || 'None')}
      ${L('9945', 'Business-use-of-home expenses (Part 7)', t.l9945_costs, 'Home costs entered. Part 7 rules and limits apply.')}
      ${L('', 'GST/HST collected / paid', null, money(r.ytd.gst_collected) + ' collected · ' + money(r.ytd.gst_paid) + ' paid on expenses')}</tbody></table></section></div>
    <footer class="small muted bk-ye-f"><p><b>Not tax advice.</b> Categories are Sydney’s best guess and Tara’s review; the accountant or CRA decides the final lines. Check: <a href="https://www.canada.ca/en/revenue-agency/services/forms-publications/forms/t2125.html">T2125 form</a> · <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/sole-proprietorships-partnerships/report-business-income-expenses/completing-form-t2125/expenses-section-form-t2125.html">expense lines</a> · <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/sole-proprietorships-partnerships/report-business-income-expenses/completing-form-t2125/business-use-home-expenses.html">home office</a> · <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/small-businesses-self-employed-income/business-income-tax-reporting/business-expenses/motor-vehicle-expenses.html">vehicle</a> · <a href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/keeping-records/where-keep-your-records-long-request-permission-destroy-them-early.html">keep records 6 years</a>.</p></footer>
  </article>
  <div class="actionsbar"><button class="btn primary" data-bk="print">${ic('print')} Print or save as PDF</button>${p.review ? `<button class="btn" data-bk="export-sheet">Write to the Books sheet</button>` : ''}<button class="btn" data-bk="csv" data-what="yearend">${ic('download')} CSV</button></div>`;
}

/* ---------- history + settings ---------- */
function history() {
  if (!perms().review) return C.header('History', '', { back: back() }) + '<p class="note">Only Tara can see the edit history.</p>';
  if (!BK.history) { loadHistory(); return C.header('Edit history', '', { back: back() }) + '<div class="empty"><div class="spinner"></div></div>'; }
  return C.header('Edit history', 'Latest ' + BK.history.length + ' changes', { back: back(), tools: '<button class="btn small-btn" data-bk="history-reload">Refresh</button>' }) + histTable(BK.history);
}
const histTable = rows => `<section class="card"><div class="bk-scroll"><table class="sales bk-table bk-hist"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Record</th><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>
  ${rows.map(h => `<tr><td class="small">${esc(h.when)}</td><td>${esc(h.who)}</td><td>${esc(h.action)}</td><td class="mono small">${h.record && /^EX-/.test(h.record) ? `<a href="#/books/expense/${esc(h.record)}">${esc(h.record)}</a>` : esc(h.record)}</td><td>${esc(h.field)}</td><td class="small">${esc(h.before)}</td><td class="small">${esc(h.after)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No changes yet.</td></tr>'}</tbody></table></div></section>`;
async function loadHistory(record) {
  try { const r = await C.api.call('booksHistory', { limit: 300, record: record || '' }); if (record) { const el = $('#bk-rec-hist'); if (el) el.innerHTML = histTable(r.result.rows); } else { BK.history = r.result.rows; C.render(); } }
  catch (e) { C.toast(e.message, true); }
}
function settings() {
  const d = D(), p = perms(), dev = C.api.auth.device() || {};
  return C.header('Settings', 'Books', { back: back() }) + `
  ${p.review ? `<section class="card"><h2>GST</h2><label class="toggle big"><input type="checkbox" data-bk-change="gst" ${d.settings.gst_registered ? 'checked' : ''}><span></span> Sydney is registered for GST</label>
  <p class="small muted">Leave this off while she is a small supplier. Verify the rules with CRA before changing it.</p></section>
  <section class="card"><h2>Google Drive</h2><p class="small">Receipts and the Books sheet are in a private folder in Sydney’s Google Drive. Only people Sydney shares it with can open these links.</p>
  <div class="actionsbar">${d.sheet_url ? `<a class="btn" href="${esc(d.sheet_url)}" target="_blank" rel="noopener">Open the Books sheet</a>` : ''}${d.folder_url ? `<a class="btn" href="${esc(d.folder_url)}" target="_blank" rel="noopener">Receipts folder</a>` : ''}</div></section>` : ''}
  <section class="card"><h2>You</h2><p>Signed in as <b>${esc(meName())}</b> (${esc(roleName(d.role))}) on ${esc(dev.name || 'this device')}.</p>
  <p class="small muted">${d.role === 'accountant' ? 'Your code opens the books only: no orders or customer details.' : ''}</p>
  ${booksOnly() ? '<button class="btn" data-act="signout">Sign out this device</button>' : ''}</section>`;
}

/* ---------- CSV ---------- */
function csvCell(v) { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function download(name, rows) {
  const blob = new Blob(['\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportCsv(what) {
  const d = D(), y = d.year, r = d.report;
  if (what === 'expenses') return download(`sydney-on-the-farm-expenses-${y}.csv`, [['ID', 'Date', 'Vendor', 'Total', 'GST', 'Category', 'T2125 line', 'Business %', 'Paid with', 'Note', 'Receipt', 'Status', 'Entered by', 'Reviewed by']].concat(d.expenses.map(e => [e.id, e.date, e.vendor, e.total, e.gst, e.category_label, e.t2125, e.business_pct, e.payment_method, e.note, e.receipt_url, e.status, e.entered_by, e.reviewed_by])));
  if (what === 'income') return download(`sydney-on-the-farm-income-${y}.csv`, [['Type', 'Date', 'Reference', 'Paid by', 'Amount', 'Square fee', 'Take-home', 'GST', 'Status']].concat(d.orders.map(o => ['Order', o.date, o.order_id, o.method, o.amount, o.fee, o.net, '', 'paid'])).concat(d.income.map(x => [x.kind === 'other' ? 'Other income' : 'Cash/market sale', x.date, x.description, x.method, x.amount, '', '', x.gst, x.status])));
  if (what === 'mileage') return download(`sydney-on-the-farm-mileage-${y}.csv`, [['Date', 'Purpose', 'From / to', 'Km', 'Entered by']].concat(d.trips.map(t => [t.date, t.purpose, t.from_to, t.km, t.entered_by])));
  if (what === 'months') return download(`sydney-on-the-farm-monthly-${y}.csv`, [['Month', 'Sales', 'Square fees', 'Expenses', 'Profit', 'GST collected', 'GST paid', 'Locked']].concat(r.months.map(m => [m.month, m.income, m.square_fees, m.expenses, m.net, m.gst_collected, m.gst_paid, m.locked ? 'yes' : ''])).concat([['Year', r.ytd.income, r.ytd.square_fees, r.ytd.expenses, r.ytd.net, r.ytd.gst_collected, r.ytd.gst_paid, '']]));
  if (what === 'yearend') { const t = r.t2125; return download(`sydney-on-the-farm-year-end-${y}.csv`, [['T2125 line', 'Name', 'Amount']].concat([['8000', 'Adjusted gross sales', t.l8000], ['8230', 'Other income', t.l8230], ['8299', 'Gross business or professional income', t.l8299], ['8320', 'Purchases during the year', t.l8320], ['8518', 'Cost of goods sold', t.l8518], ['8519', 'Gross profit (or loss)', t.l8519]]).concat(t.part4.filter(x => x.amount).map(x => [x.line, x.name, x.amount])).concat([['9368', 'Total expenses', t.l9368], ['9369', 'Net income (loss) before adjustments', t.l9369], ['9936', 'Equipment for CCA (not in total)', t.l9936_items.reduce((n, x) => n + x.amount, 0)], ['9945', 'Home costs entered (not in total)', t.l9945_costs], ['Chart A', 'Business km', t.mileage_km]])); }
}

/* ---------- receipt capture ---------- */
async function handleReceipt(file) {
  if (!navigator.onLine) return C.toast('No connection. Receipts need the internet to save.', true);
  C.openSheet('Reading the receipt', '<div class="empty"><div class="spinner" aria-hidden="true"></div><p>Saving the photo and reading it…</p></div>');
  try {
    let data, mime;
    if (file.type === 'application/pdf') { if (file.size > 7.5 * 1024 * 1024) throw new Error('That PDF is too big (8 MB at most).'); data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); }); mime = 'application/pdf'; BK.receiptUrl = ''; }
    else {
      const url = URL.createObjectURL(file), img = new Image(); img.src = url;
      try { await img.decode(); } catch { throw new Error('That picture could not be opened. Try taking it again.'); }
      const out = await compressImage(img, null, 2000, 1.6 * 1024 * 1024); data = out.b64; mime = 'image/jpeg'; BK.receiptUrl = url;
    }
    const r = await C.api.call('booksReceipt', { data, mime });
    BK.receipt = r.result; BK.prefill = null; C.closeSheet(); C.go('#/books/new'); C.render();
  } catch (e) { C.closeSheet(); C.toast(e.message, true); }
}
async function handleCsv(file) {
  if (file.size > 1900000) return C.toast('That file is too big. Download a shorter date range.', true);
  BK.bankCsv = await file.text();
  try { const r = await C.api.call('booksBankPreview', { csv: BK.bankCsv }); BK.bankPrev = r.result; C.render(); } catch (e) { C.toast(e.message, true); }
}
function readMapping(f) { const m = {}; COLS.forEach(([k]) => { m[k] = Number(f['m_' + k].value); }); m.date_format = f.date_format.value; m.amount_sign = f.amount_sign.value; return m; }

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  if (C && C.S.view === 'books' && e.target.closest('[data-act="refresh"]')) { BK.at = 0; BK.history = null; load(true); }
  const el = e.target.closest('[data-bk]'); if (!el || !C) return;
  const a = el.dataset.bk, id = el.dataset.id;
  if (a === 'month') { BK.f.month = el.dataset.month; BK.f.status = 'all'; BK.dkf.expenses.month = el.dataset.month; BK.dkf.expenses.status = 'all'; return; }      // the link goes to the list
  e.preventDefault();
  if (a === 'reload') return load(true);
  if (a === 'fstatus') { BK.f.status = el.dataset.v; return C.render(); }
  if (a === 'bankf') { BK.bankFilter = el.dataset.v; return C.render(); }
  if (a === 'sel-all') { el.dataset.ids.split(',').filter(Boolean).forEach(x => BK.sel.add(x)); return C.render(); }
  if (a === 'review-sel') { if (!BK.sel.size) return C.toast('Tick the ones you checked first.', true); const ids = [...BK.sel]; BK.sel.clear(); return act('booksReview', { kind: 'expense', ids }); }
  if (a === 'add-income') return incomeSheet(null);
  if (a === 'edit-income') return incomeSheet(D().income.find(x => x.id === id));
  if (a === 'del-income') { if (confirm('Delete this sale?')) return act('booksDeleteIncome', { id }); return; }
  if (a === 'del-expense') { if (confirm('Delete this expense? The receipt photo stays in the private folder.')) { const r = await act('booksDeleteExpense', { id }); if (r) C.go('#/books/expenses'); } return; }
  if (a === 'del-trip') { if (confirm('Delete this trip?')) return act('booksDeleteTrip', { id }); return; }
  if (a === 'show-receipt') {
    el.disabled = true; el.textContent = 'Loading…';
    try { const r = await C.api.call('booksReceiptImage', { expense_id: id }); const b64 = r.result.data.replace(/-/g, '+').replace(/_/g, '/');
      if (/pdf/.test(r.result.mime)) { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); window.open(URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })), '_blank'); el.disabled = false; el.textContent = 'Show the receipt'; return; }
      BK.img[id] = 'data:' + r.result.mime + ';base64,' + b64; C.render(); } catch (x) { C.toast(x.message, true); el.disabled = false; }
    return;
  }
  if (a === 'rec-history') return loadHistory(id);
  if (a === 'history-reload') { BK.history = null; return C.render(); }
  if (a === 'lock') { const lock = el.dataset.locked !== '1'; if (lock && !confirm('Lock ' + mLabel(el.dataset.month, true) + '? Nobody can add or change anything in it until you unlock it.')) return; return act('booksLockMonth', { month: el.dataset.month, locked: lock }); }
  if (a === 'print') return window.print();
  if (a === 'export-sheet') return act('booksExportSheet', {}, 'Written to the Books sheet.');
  if (a === 'csv') return exportCsv(el.dataset.what);
  if (a === 'bank-cancel') { BK.bankPrev = null; BK.bankCsv = ''; return C.render(); }
  if (a === 'bank-recheck') { const f = el.closest('form'); try { const r = await C.api.call('booksBankPreview', { csv: BK.bankCsv }); const m = readMapping(f); BK.bankPrev = Object.assign(r.result, { mapping: Object.assign(r.result.mapping, m) }); C.render(); } catch (x) { C.toast(x.message, true); } return; }
  if (a === 'bank-match') return act('booksBankSet', { id, expense_id: el.dataset.exp }, 'Matched.');
  if (a === 'bank-set') return act('booksBankSet', { id, status: el.dataset.v });
  if (a === 'bank-make') { const b = D().bank.find(x => x.id === id); BK.receipt = null; BK.prefill = { date: b.date, vendor: b.description.slice(0, 60), total: Math.abs(b.amount), gst: '', note: 'No receipt (from bank statement)', bank_id: b.id, business_pct: 100 }; return C.go('#/books/new'); }
});
document.addEventListener('change', e => {
  const el = e.target; if (!C) return;
  if (el.dataset.bkFile === 'receipt') { const f = el.files[0]; el.value = ''; if (f) handleReceipt(f); return; }
  if (el.dataset.bkFile === 'csv') { const f = el.files[0]; el.value = ''; if (f) handleCsv(f); return; }
  if (el.dataset.bkSel) { if (el.checked) BK.sel.add(el.dataset.bkSel); else BK.sel.delete(el.dataset.bkSel); return; }
  const k = el.dataset.bkChange; if (!k) return;
  if (k === 'year') { BK.year = Number(el.value); BK.f.month = 'all'; BK.data = Object.assign({}, BK.data, { year: -1 }); BK.at = 0; return load(true); }
  if (k === 'fmonth') { BK.f.month = el.value; return C.render(); }
  if (k === 'fcat') { BK.f.cat = el.value; return C.render(); }
  if (k === 'cathint') { const c = cat(el.value), h = $('#cathint'); if (h) h.textContent = c ? c.hint : ''; return; }
  if (k === 'gst') return act('booksSettings', { gst_registered: el.checked });
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!f.dataset || !f.dataset.bkform || !C) return;
  e.preventDefault(); const k = f.dataset.bkform, err = $('#bk-err'); if (err) err.textContent = '';
  if (k === 'expense') {
    const args = { id: f.dataset.id, date: f.date.value, vendor: f.vendor.value, total: f.total.value, gst: f.gst.value, category: f.category.value, payment_method: f.payment_method.value, business_pct: f.business_pct.value, note: f.note.value };
    if (f.reviewed) args.status = f.reviewed.checked ? 'reviewed' : 'needs review';
    if (!f.dataset.id && BK.receipt) { args.receipt_file_id = BK.receipt.file_id; args.ocr = BK.receipt.parsed.found.join(', '); }
    if (!f.dataset.id && BK.prefill && BK.prefill.bank_id) args.bank_id = BK.prefill.bank_id;
    try { const r = took(await C.api.call('booksSaveExpense', Object.assign({ year: BK.year }, args))); C.toast(r.message || 'Saved.');
      if (!f.dataset.id) { BK.receipt = null; BK.prefill = null; if (BK.receiptUrl) URL.revokeObjectURL(BK.receiptUrl); BK.receiptUrl = ''; C.go(args.bank_id ? '#/books/bank' : '#/books'); } else C.render(); }
    catch (x) { if (err) err.textContent = x.message; else C.toast(x.message, true); }
    return;
  }
  if (k === 'trip') return act('booksSaveTrip', { date: f.date.value, km: f.km.value, purpose: f.purpose.value, from_to: f.from_to.value });
  if (k === 'bankimport') { const r = await act('booksBankImport', { csv: BK.bankCsv, mapping: readMapping(f), account: f.account.value }); if (r) { BK.bankPrev = null; BK.bankCsv = ''; BK.bankFilter = 'todo'; C.render(); } }
});

export const ctx = () => C;
export { D, perms, cats, cat, money, mLabel, day, esc, ic, statusPill, roleName, act, took, load, download, csvCell, exportCsv, yearPicker, histTable, loadHistory, handleReceipt, incomeSheet, incRows, meName, bankImport, snapBtn, MONTHS_LONG };
