/* On the Farm Management: the private management app for Sydney on the Farm. */
import { CONFIG } from './config.js';
import * as api from './api.js';
import * as O from './ops.js';
import { icon } from './icons.js';
import * as P from './platform.js';
import * as Bk from './books.js';     // BOOKS HOOK
import * as St from './stats.js';
const { esc, money, money0, dz, fmtDay } = O;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const S = { snap: null, week: null, view: 'today', arg: '', filters: { week: 'current', q: '', status: 'all', method: 'all', spot: 'all' }, includeReview: false, loading: false, lastError: '' };
const NAV = [['today', 'Today'], ['orders', 'Orders'], ['bake', 'Bake list'], ['batches', 'Batches'], ['lists', 'Checklist'], ['run', 'Pickup & delivery'], ['weeks', 'Weeks'], ['products', 'Products'], ['recipes', 'Recipes'], ['customers', 'Customers'], ['sales', 'Sales'], ['stats', 'Stats'], ['books', 'Books'], ['menu', 'Settings']];
const TABS = [['today', 'Today'], ['orders', 'Orders'], ['bake', 'Bake'], ['batches', 'Batches'], ['more', 'More']];
const MORE_VIEWS = ['lists', 'run', 'weeks', 'products', 'recipes', 'customers', 'sales', 'stats', 'books', 'menu'];
const canBooks = () => !!(S.snap && S.snap.me && S.snap.me.books && S.snap.me.books.view);     // BOOKS HOOK
const wide = () => window.matchMedia('(min-width: 768px)').matches;

/* ---------- boot ---------- */
/* A pairing link (…/manage/#pair=CODE or ?pair=CODE) fills in the code.
 * On iOS/iPadOS Safari (not the Home Screen app) we leave the code in the address bar and do not redeem it:
 * Safari and the Home Screen app have separate storage, so redeeming here would use up the one-time code.
 * If iOS saves this page as the Home Screen start URL, the installed app can then auto-pair. */
let allowSafariPair = false;
function isIosDevice() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
}
function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
}
function shouldHoldForIosInstall() { return isIosDevice() && !isStandaloneApp() && !allowSafariPair; }
function pairCodeFromLocation() {
  try { const q = new URLSearchParams(location.search).get('pair'); if (q && /^[A-Za-z0-9-]+$/.test(q)) return q; } catch { /* ignore */ }
  const m = /(?:^#|&)pair=([A-Za-z0-9-]+)/.exec(location.hash);
  return m ? m[1] : '';
}
function pairWhoFromLocation() {
  let w = '';
  try { w = new URLSearchParams(location.search).get('who') || ''; } catch { /* ignore */ }
  if (!w) { const m = /(?:^#|&)who=([^&]+)/.exec(location.hash); if (m) { try { w = decodeURIComponent(m[1]); } catch { w = m[1]; } } }
  return w.replace(/[^A-Za-z\u00C0-\u017F' -]/g, '').trim().slice(0, 30);
}
function prettyCode(code) {
  const c = String(code || '').replace(/-/g, '').toUpperCase();
  return c.length === 10 ? c.slice(0, 5) + '-' + c.slice(5) : String(code || '').toUpperCase();
}
function clearPairFromLocation() {
  const url = new URL(location.href);
  let changed = false;
  if (url.searchParams.has('pair')) { url.searchParams.delete('pair'); changed = true; }
  if (url.searchParams.has('who')) { url.searchParams.delete('who'); changed = true; }
  if (/(?:^#|&)pair=/.test(url.hash)) { url.hash = '#/today'; changed = true; }
  if (changed) history.replaceState(null, '', url.pathname + url.search + (url.hash || '#/today'));
}
function takePairCode() {
  const fromUrl = pairCodeFromLocation();
  if (!fromUrl) return false;
  sessionStorage.setItem('sk_pair', fromUrl);
  const who = pairWhoFromLocation(); if (who) sessionStorage.setItem('sk_pair_who', who); else sessionStorage.removeItem('sk_pair_who');
  if (!shouldHoldForIosInstall()) clearPairFromLocation();
  return true;
}
function boot() {
  takePairCode();
  if (!api.auth.token()) {
    if (shouldHoldForIosInstall()) return showPair();
    const held = sessionStorage.getItem('sk_pair') || '';
    if (held && isStandaloneApp()) return autoPair(held);
    return showPair();
  }
  showApp();
  S.snap = api.cache.snapshot();
  if (S.snap) { S.week = S.week || S.snap.current_week; render(); }
  else $('#view').innerHTML = '<div class="empty"><div class="spinner" aria-hidden="true"></div><p>Loading the kitchen…</p></div>';
  refresh(true);
  setInterval(() => { if (document.visibilityState === 'visible') refresh(false); }, CONFIG.REFRESH_SECONDS * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(false); });
  window.addEventListener('online', () => refresh(true));
  window.addEventListener('offline', () => renderBanner());
}
async function refresh(flushFirst) {
  if (S.loading) return; S.loading = true; renderBanner();
  try {
    if (flushFirst && api.queue.list().length) { const f = await api.flush(); if (f.sent) toast(f.sent + ' saved change' + (f.sent > 1 ? 's' : '') + ' sent.'); f.errors.forEach(e => toast('Not saved: ' + e.label + ' (' + e.error + ')', true)); }
    S.snap = await api.snapshot(); S.lastError = '';
    if (S.snap.me && S.snap.me.user) api.auth.setUser(S.snap.me.user.name);
    if (!S.week) S.week = S.snap.current_week;
    const dev = api.auth.device();
    if (dev && dev.paired && Date.now() - new Date(dev.paired).getTime() > CONFIG.ROTATE_DAYS * 864e5) { try { await api.call('rotate'); } catch { /* next time */ } }
  } catch (e) {
    if (e.code === 'unauthorized') { S.loading = false; return showPair('This device was signed out. Sign in again with your personal code.'); }
    S.lastError = e.code === 'network' ? 'offline' : e.message;
  }
  S.loading = false; render();
}

/* ---------- pairing ---------- */
function guessName() { const u = navigator.userAgent; return /iPad|Macintosh/.test(u) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android phone' : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows PC' : /CrOS/.test(u) ? 'Chromebook' : 'Computer'; }
async function autoPair(code) {
  $('#app').hidden = true; const p = $('#pair'); p.hidden = false;
  p.innerHTML = `<div class="pair-card">
    <img src="icons/badge.svg" alt="" class="pair-badge" width="96" height="96">
    <h1>On the Farm Management</h1><p class="script">orders, baking &amp; pickups</p>
    <div class="spinner" aria-hidden="true"></div>
    <p>Pairing this device…</p>
  </div>`;
  try {
    await api.pair(code, guessName());
    sessionStorage.removeItem('sk_pair'); sessionStorage.removeItem('sk_pair_who');
    clearPairFromLocation();
    showApp();
    if (!/^#\//.test(location.hash)) location.hash = '#/today';
    S.snap = null;
    await refresh(false);
  } catch (x) { showPair(x.message); }
}
function showPair(msg) {
  $('#app').hidden = true; const p = $('#pair'); p.hidden = false;
  const code = sessionStorage.getItem('sk_pair') || pairCodeFromLocation() || '';
  const who = sessionStorage.getItem('sk_pair_who') || pairWhoFromLocation() || '';
  if (shouldHoldForIosInstall()) {
    const personal = !!who;
    p.innerHTML = `<div class="pair-card">
      <img src="icons/badge.svg" alt="" class="pair-badge" width="96" height="96">
      <h1>On the Farm Management</h1><p class="script">orders, baking &amp; pickups</p>
      ${msg ? `<p class="note warn">${esc(msg)}</p>` : ''}
      <h2>Add On the Farm Management to your Home Screen first</h2>
      <p>${personal ? 'This keeps the app signed in on this iPhone or iPad. Your code isn’t used up here, so you’ll type it into the app once it’s on your Home Screen.' : 'This keeps the app signed in on your iPhone or iPad. You only need one pairing code.'}</p>
      <ol class="install-steps">
        <li><b>On iPhone:</b> tap the Share button at the bottom of Safari (the square with the arrow pointing up).</li>
        <li><b>On iPad:</b> tap the Share button at the top of Safari (the same square with the arrow).</li>
        <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        <li>Open <b>On the Farm</b> from your Home Screen${code ? ' and type this code there:' : ' and type your personal code there.'}</li>
      </ol>
      ${code ? `<p class="pair-code-show mono" aria-label="Pairing code">${esc(prettyCode(code))}</p>
      <p class="note">${personal ? `This is <b>${esc(who)}’s</b> personal code. Type it into the Home Screen app. It keeps working on ${esc(who)}’s other phones and iPads too, so keep it private.` : 'This code is still unused, and it’s good for 30 minutes.'}</p>` : `<p class="small muted">Your personal code is in the order Sheet: <b>Sydney on the Farm › On the Farm Management: show or reset a person’s code</b>.</p>
      <p><button type="button" class="linkbtn pair-anyway" data-act="pair-safari">Pair in Safari anyway</button></p>`}
    </div>`;
    return;
  }
  p.innerHTML = `<div class="pair-card">
    <img src="icons/badge.svg" alt="" class="pair-badge" width="96" height="96">
    <h1>On the Farm Management</h1><p class="script">orders, baking &amp; pickups</p>
    ${msg ? `<p class="note warn">${esc(msg)}</p>` : ''}
    <form data-form="pair" class="stack" autocomplete="off">
      <label class="field"><span>${who ? esc(who) + '’s code' : 'Your personal code'}</span><input name="code" class="mono big" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="ABCDE-FGHJK" value="${esc(code)}" required maxlength="20"></label>
      <label class="field"><span>Name this device</span><input name="name" value="${esc(guessName())}" maxlength="40"></label>
      <button class="btn primary big" type="submit">${icon('lock')} Sign in this device</button>
      <p class="err" id="pair-err" role="alert"></p>
    </form>
    <p class="small muted">Everyone has their own code. Find yours in the order Sheet: <b>Sydney on the Farm › On the Farm Management: show or reset a person’s code</b>. A one-time code (for lending a device) works once, for 30 minutes.</p>
  </div>`;
}
function showApp() { $('#pair').hidden = true; $('#app').hidden = false; }

/* ---------- routing ---------- */
function parseHash() { const m = /^#\/([a-z]+)(?:\/(.+))?/.exec(location.hash || ''); S.view = m ? m[1] : 'today'; S.arg = m && m[2] ? decodeURIComponent(m[2]) : ''; }
window.addEventListener('hashchange', () => {
  if (takePairCode()) {
    if (api.auth.token()) return;
    if (shouldHoldForIosInstall()) return showPair();
    const held = sessionStorage.getItem('sk_pair') || '';
    if (held && isStandaloneApp()) return autoPair(held);
    return showPair();
  }
  parseHash(); render(); const v = $('#view'); if (v && !wide()) window.scrollTo(0, 0);
});
const go = h => { location.hash = h; };

/* ---------- shell ---------- */
function render() {
  if (!S.snap) return;
  parseHash();
  if (Bk.booksOnly()) return renderBooksOnly();     // BOOKS HOOK: Tara (Accountant) sees the books only
  const navView = S.view === 'add' ? 'orders' : (MORE_VIEWS.includes(S.view) && !wide() ? 'more' : S.view);
  $('#rail').innerHTML = `<div class="rail-brand"><img src="icons/badge.svg" alt="" width="44" height="44"><div><b>On the Farm Management</b><span>Sydney on the Farm</span></div></div>
    <nav aria-label="Sections">${NAV.filter(([v]) => v !== 'books' || canBooks()).map(([v, t]) => `<a href="#/${v}" class="${S.view === v || (v === 'orders' && S.view === 'add') ? 'on' : ''}" ${S.view === v ? 'aria-current="page"' : ''}>${icon(v)}<span>${t}</span>${v === 'orders' ? badge(reviewCount()) : ''}</a>`).join('')}</nav>
    <a href="#/add" class="btn primary rail-add">${icon('plus')}<span>Phone order</span></a>`;
  if (S.view === 'books' && Bk.desk()) $('#rail').innerHTML = Bk.railHtml(false);     // BOOKS HOOK: computer layout gets the books sidebar
  $('#tabs').innerHTML = TABS.map(([v, t]) => `<a href="#/${v}" class="${navView === v ? 'on' : ''}" ${navView === v ? 'aria-current="page"' : ''}>${icon(v)}<span>${t}</span>${v === 'orders' ? badge(reviewCount()) : ''}</a>`).join('');
  renderBanner();
  const views = { today: vToday, orders: vOrders, bake: vBake, lists: vLists, run: vRun, customers: vCustomers, sales: vSales, stats: St.vStats, menu: vMenu, more: vMore, add: vAdd, books: Bk.vBooks, weeks: P.vWeeks, products: P.vProducts, recipes: P.vRecipes, batches: P.vBatches };
  $('#view').innerHTML = (views[S.view] || vToday)();
  document.title = (NAV.find(n => n[0] === S.view) || ['', 'On the Farm Management'])[1] + ' · On the Farm Management';
  $('#app').dataset.view = S.view;
}
/* BOOKS HOOK: the Accountant's code opens the books only (the server sends no orders or customers). */
function renderBooksOnly() {
  if (S.view !== 'books') { location.replace('#/books'); S.view = 'books'; S.arg = ''; }
  const here = Bk.currentPath(), on = h => here === h || (h === 'books/expenses' && here === 'books/expense');
  $('#rail').innerHTML = Bk.railHtml(true);
  $('#tabs').innerHTML = Bk.BOOKS_TABS.map(([h, t, i]) => { const o = on(h) || (h === 'books/settings' && ['books/settings', 'books/history', 'books/income', 'books/yearend', 'books/mileage', 'books/bank'].includes(here)); return `<a href="#/${h}" class="${o ? 'on' : ''}" ${o ? 'aria-current="page"' : ''}>${icon(i)}<span>${t}</span></a>`; }).join('');
  renderBanner();
  $('#view').innerHTML = Bk.vBooks();
  document.title = 'Books · On the Farm Management';
  $('#app').dataset.view = 'books';
}
const badge = n => n ? `<span class="count" aria-label="${n} to review">${n}</span>` : '';
const reviewCount = () => (S.snap.orders || []).filter(O.isReview).length;
function renderBanner() {
  const b = $('#banner'); if (!b) return;
  const q = api.queue.list().length, off = !navigator.onLine || S.lastError === 'offline', at = api.cache.savedAt();
  const parts = [];
  if (off) parts.push(`${icon('cloud')} Offline. Showing what was saved ${at ? O.fmtTime(at, CONFIG.TIMEZONE) : 'earlier'}.`);
  else if (S.lastError) parts.push(`${icon('alert')} ${esc(S.lastError)}`);
  if (q) parts.push(`${q} change${q > 1 ? 's' : ''} waiting to send.`);
  (S.snap && S.snap.warnings || []).forEach(w => parts.push(`${icon('alert')} ${esc(w)}`));
  b.innerHTML = parts.length ? `<div class="banner ${off ? 'off' : ''}">${parts.join(' ')}</div>` : '';
  const r = $('#refresh'); if (r) r.classList.toggle('spin', S.loading);
}
function header(title, sub = '', opts = {}) {
  return `<header class="vhead">${opts.back ? `<a class="iconbtn back" href="${opts.back}" aria-label="Back">${icon('back')}</a>` : ''}
    <div class="vtitle"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
    <div class="vtools">${opts.tools || ''}<button class="iconbtn" id="refresh" data-act="refresh" aria-label="Refresh">${icon('refresh')}</button></div></header>`;
}
function weekBar() {
  const weeks = O.weeksWithOrders(S.snap), i = weeks.indexOf(S.week), cur = S.week === S.snap.current_week;
  const older = weeks[i + 1] || O.addDays(S.week, -7), newer = S.week < S.snap.current_week ? (weeks[i - 1] || O.addDays(S.week, 7)) : O.addDays(S.week, 7);
  return `<div class="weekbar" role="group" aria-label="Order week">
    <button class="iconbtn" data-act="week" data-week="${older}" aria-label="Earlier week">${icon('back')}</button>
    <div class="weeklabel"><b>${esc(O.weekShort(S.snap, S.week))}</b><span>${esc(O.weekLabel(S.snap, S.week))}${cur ? ' · this week' : ''}</span></div>
    <button class="iconbtn" data-act="week" data-week="${newer}" aria-label="Later week">${icon('next')}</button>
    ${cur ? '' : `<button class="chip" data-act="week" data-week="${S.snap.current_week}">This week</button>`}</div>`;
}
const chip = (stage) => `<span class="stage ${O.stageClass(stage)}">${esc(stage)}</span>`;
const flags = o => `${o.custom ? '<span class="flag custom">Custom</span>' : ''}${o.allergy ? `<span class="flag allergy" title="Allergy note">${icon('alert')}Allergy</span>` : ''}${O.isActive(o) && !o.paid ? '<span class="flag unpaid">Unpaid</span>' : ''}${o._pending ? '<span class="flag pend">Waiting to send</span>' : ''}`;

/* ---------- Today ---------- */
function vToday() {
  const d = O.dashboard(S.snap, S.week), ord = d.ordering, w = d.days;
  const status = ord ? (ord.paused ? ['Paused', 'warn'] : ord.sold_out ? ['Sold out', 'warn'] : ord.open ? ['Open', 'ok'] : ['Closed', '']) : null;
  const pct = d.dozens.quota ? Math.min(100, Math.round(d.dozens.used / d.dozens.quota * 100)) : 0;
  const stages = ['Needs review', 'Confirmed', 'Approved', 'Paid', 'Baked', 'Packed', 'Ready', 'Picked up', 'Delivered', 'Declined', 'Cancelled'].filter(s => d.counts[s]);
  const bake = O.bakeList(S.snap, S.week), cl = O.weekChecklist(S.snap, S.week);
  const reviewCard = `<article class="card ${d.alerts.review.length ? 'attn review-card' : ''}"><h2>${icon('alert')} Custom orders to review <span class="pill">${d.alerts.review.length}</span></h2>
      ${d.alerts.review.length ? `<p class="small muted">Over ${dz(Number((S.snap.settings || {}).CUSTOM_ORDER_THRESHOLD_DOZENS) || 3)} dozen. These wait for you; they do not use the weekly dozens.</p><ul class="rows">${d.alerts.review.map(reviewRow).join('')}</ul>` : '<p class="muted">Nothing waiting. Regular orders confirm themselves.</p>'}</article>`;
  return header('Today', esc(fmtDay(S.snap.today, true))) + weekBar() + `
  ${status ? `<div class="statusline ${status[1]}"><b>Ordering: ${status[0]}</b><span>${esc(ord.message_short || '')}</span><a href="#/menu" class="small">Change</a></div>` : ''}
  ${d.alerts.review.length ? reviewCard : ''}
  <section class="grid cards">
    <article class="card stat"><h2>Dozens this week</h2>
      <div class="big">${dz(d.dozens.used)} <small>of ${d.dozens.quota ? dz(d.dozens.quota) : '∞'}</small></div>
      <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${d.dozens.quota}" aria-valuenow="${d.dozens.used}" aria-label="Dozens used"><span data-w="${pct}"></span></div>
      <p class="small muted">${d.dozens.left == null ? 'No weekly cap' : dz(d.dozens.left) + ' dozen left'}${d.dozens.custom ? ` · plus ${dz(d.dozens.custom)} dozen in custom orders (not counted)` : ''}</p></article>
    <article class="card stat"><h2>Orders</h2><div class="big">${d.live}</div>
      <div class="chips">${stages.map(s => `<a class="stage ${O.stageClass(s)}" href="#/orders" data-act="filter" data-status="${s}">${esc(s)} ${d.counts[s]}</a>`).join('') || '<span class="muted small">No orders yet</span>'}</div></article>
    <article class="card stat money-card"><h2>Money</h2>
      <dl class="money"><div><dt>Ordered</dt><dd>${money0(d.revenue.ordered)}</dd></div><div><dt>Confirmed</dt><dd>${money0(d.revenue.confirmed)}</dd></div><div><dt>Paid</dt><dd class="ok">${money0(d.revenue.paid)}</dd></div>
      ${d.revenue.paid ? `<div><dt>Square fees</dt><dd>${money0(d.revenue.fees)}</dd></div><div><dt>Take-home</dt><dd class="ok">${money0(d.revenue.take_home)}</dd></div>` : ''}</dl>
      ${d.revenue.fee_pending ? `<p class="small muted">Square fee not in yet on ${d.revenue.fee_pending} paid order${d.revenue.fee_pending > 1 ? 's' : ''} (usually a few minutes).</p>` : ''}
      ${d.revenue.unpriced ? `<p class="small warn-text">${d.revenue.unpriced} order${d.revenue.unpriced > 1 ? 's' : ''} without a total yet</p>` : ''}</article>
    <article class="card stat"><h2>Next pickup</h2><div class="big serif">${esc(fmtDay(w.pickup, true))}</div>
      <ul class="plain small">${(S.snap.pickup_spots || []).map(s => `<li><b>${esc(s.label)}</b> · ${esc(s.times)}</li>`).join('')}</ul>
      <p class="small muted">Bake day ${esc(fmtDay(w.bake, true))} · orders close ${esc(fmtDay(w.close))}</p></article>
  </section>
  <section class="grid two">
    ${d.alerts.review.length ? '' : reviewCard}
    <article class="card"><h2>Unpaid confirmed orders <span class="pill">${d.alerts.unpaid.length}</span></h2>
      ${d.alerts.unpaid.length ? `<ul class="rows">${d.alerts.unpaid.slice(0, 8).map(o => `<li><a class="row" href="#/orders/${esc(o.id)}"><span><b>${esc(o.customer)}</b><small>${esc(o.id)} · ${chip(o.stage)}</small></span><span class="amt">${money(o.total)}</span></a></li>`).join('')}</ul>${d.alerts.unpaid.length > 8 ? `<a href="#/orders" data-act="filter" data-status="unpaid" class="small">See all ${d.alerts.unpaid.length}</a>` : ''}` : '<p class="muted">Everyone has paid. 🎉</p>'}</article>
    <article class="card ${d.alerts.allergy.length ? 'allergy-card' : ''}"><h2>${icon('alert')} Allergy notes <span class="pill">${d.alerts.allergy.length}</span></h2>
      ${d.alerts.allergy.length ? `<ul class="rows">${d.alerts.allergy.map(o => `<li><a class="row" href="#/orders/${esc(o.id)}"><span><b>${esc(o.customer)}</b><small class="allergy-text">${esc(o.allergy)}</small></span>${icon('next')}</a></li>`).join('')}</ul>` : '<p class="muted">No allergy notes this week.</p>'}</article>
    <article class="card"><h2>This week’s jobs</h2>
      <a class="row" href="#/bake"><span><b>Bake list</b><small>${dz(bake.dozens)} dozen · ${bake.cookies} cookies · ${bake.products.length} kinds</small></span>${icon('next')}</a>
      <a class="row" href="#/lists"><span><b>Checklist</b><small>${cl.done} of ${cl.total} done</small></span>${icon('next')}</a>
      <a class="row" href="#/run"><span><b>Pickup &amp; delivery run sheet</b><small>${O.runSheet(S.snap, S.week).count} orders for ${esc(fmtDay(w.pickup))}</small></span>${icon('next')}</a>
      <a class="btn primary" href="#/add">${icon('plus')} Add a phone order</a></article>
  </section>`;
}
function reviewRow(o) {
  return `<li class="review"><a class="row" href="#/orders/${esc(o.id)}"><span><b>${esc(o.customer)}</b><small>${esc(O.itemsText(o))}</small><small>${esc(o.id)} · needed ${esc(fmtDay(o.needed_by))} · ${dz(o.dozens)} dozen · ${money(o.total)}</small></span></a>
    <div class="actions"><button class="btn primary" data-act="approve" data-id="${esc(o.id)}">Approve</button><button class="btn" data-act="decline" data-id="${esc(o.id)}">Decline</button></div></li>`;
}

/* ---------- Orders ---------- */
function vOrders() {
  const f = S.filters, weekVal = f.week === 'current' ? S.week : f.week;
  const list = O.filterOrders(S.snap, Object.assign({}, f, { week: weekVal }));
  const sel = S.arg && (S.snap.orders || []).find(o => o.id === S.arg);
  const spots = (S.snap.pickup_spots || []).map(s => [s.id, s.label.split(':')[0]]).concat((S.snap.delivery_areas || []).map(a => [a.id, 'Delivery: ' + a.label]));
  const listHtml = `<div class="filters">
      <label class="search"><span class="sr">Search orders</span><input type="search" id="q" placeholder="Search name, order number, item…" value="${esc(f.q)}" autocomplete="off"></label>
      <div class="chips scroll" role="group" aria-label="Status">${[['all', 'All'], ['review', 'To review'], ['open', 'In progress'], ['unpaid', 'Unpaid'], ['Ready', 'Ready'], ['done', 'Done'], ['closed', 'Declined / cancelled']].map(([v, t]) => `<button class="chip ${f.status === v ? 'on' : ''}" data-act="filter" data-status="${v}" aria-pressed="${f.status === v}">${t}</button>`).join('')}</div>
      <div class="selects">
        <label><span class="sr">Week</span><select data-filter="week"><option value="current" ${f.week === 'current' ? 'selected' : ''}>${esc(O.weekShort(S.snap, S.week))}</option><option value="all" ${f.week === 'all' ? 'selected' : ''}>All weeks</option>${O.weeksWithOrders(S.snap).filter(x => x !== S.week).map(x => `<option value="${x}" ${f.week === x ? 'selected' : ''}>${esc(O.weekShort(S.snap, x))}</option>`).join('')}</select></label>
        <label><span class="sr">Pickup or delivery</span><select data-filter="method"><option value="all">Pickup &amp; delivery</option><option value="pickup" ${f.method === 'pickup' ? 'selected' : ''}>Pickup</option><option value="delivery" ${f.method === 'delivery' ? 'selected' : ''}>Delivery</option></select></label>
        <label><span class="sr">Location</span><select data-filter="spot"><option value="all">All locations</option>${spots.map(([v, t]) => `<option value="${esc(v)}" ${f.spot === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      </div></div>
    <p class="small muted count-line">${list.length} order${list.length === 1 ? '' : 's'}</p>
    <ul class="olist">${list.map(o => `<li><a href="#/orders/${esc(o.id)}" class="orow ${sel && sel.id === o.id ? 'on' : ''} ${O.isLive(o) ? '' : 'dim'}">
      <span class="o1"><b>${esc(o.customer)}</b>${chip(o.stage)}</span>
      <span class="o2">${esc(O.itemsText(o))}</span>
      <span class="o3"><span>${esc(o.id)} · ${esc(fmtDay(o.needed_by))} · ${esc(o.method === 'delivery' ? 'Delivery' : (S.snap.pickup_spots.find(s => s.id === o.pickup_id) || { label: 'Pickup' }).label.split(':')[0])}</span><b>${money(o.total)}</b></span>
      <span class="o4">${flags(o)}</span></a></li>`).join('') || '<li class="empty small">No orders match.</li>'}</ul>`;
  const tools = `<a class="btn small-btn" href="#/add">${icon('plus')}<span>Phone order</span></a>`;
  if (wide()) return header('Orders', esc(O.weekLabel(S.snap, S.week)), { tools }) + `<div class="split"><div class="pane list">${listHtml}</div><div class="pane detail">${sel ? orderDetail(sel) : '<div class="empty"><p>Pick an order to see it here.</p></div>'}</div></div>`;
  if (sel) return orderDetail(sel, true);
  return header('Orders', '', { tools }) + listHtml;
}
function orderDetail(o, phone) {
  const next = O.nextStage(o), idx = O.stepIndex(o), cl = O.orderChecklist(S.snap, o), tel = String(o.phone || '').replace(/[^\d+]/g, '');
  const steps = O.STAGE_STEPS.map((s, i) => `<li class="${i < idx ? 'past' : i === idx ? 'now' : ''}"><span>${s === 'Done' ? (o.method === 'delivery' ? 'Delivered' : 'Picked up') : s === 'Confirmed' && o.custom ? 'Approved' : s}</span></li>`).join('');
  return `${phone ? header(esc(o.customer), esc(o.id), { back: '#/orders' }) : `<div class="dhead"><h2>${esc(o.customer)}</h2><p class="muted">${esc(o.id)}</p></div>`}
  <div class="detail-body">
    <div class="dstatus">${chip(o.stage)}${flags(o)}<span class="small muted">Received ${esc(O.fmtTime(o.received_at, CONFIG.TIMEZONE))}</span></div>
    ${o.allergy ? `<div class="allergy-banner" role="note">${icon('alert')}<div><b>Allergy note</b><p>${esc(o.allergy)}</p></div></div>` : ''}
    ${O.isReview(o) ? `<div class="card attn"><h3>${o.custom ? 'Custom order request' : 'Waiting for review'}</h3><p class="small">Approving emails ${esc(o.customer.split(' ')[0])} the confirmation with the total and the Square payment link. Declining sends a polite note (you can add a reason).</p>
      <div class="actions wide"><button class="btn primary big" data-act="approve" data-id="${esc(o.id)}">Approve</button><button class="btn big" data-act="decline" data-id="${esc(o.id)}">Decline</button></div></div>` : ''}
    ${O.isActive(o) ? `<ol class="stepper" aria-label="Progress">${steps}</ol>
      ${next ? `<button class="btn primary big next" data-act="stage" data-id="${esc(o.id)}" data-stage="${next}">${icon('check')} ${O.NEXT_LABEL[next]}</button>` : '<p class="done-line">All done. Thank you! 🍪</p>'}` : ''}
    ${!O.isLive(o) ? `<div class="card muted-card"><p><b>${esc(o.stage)}.</b> ${o.note_to_customer ? 'Reason sent: ' + esc(o.note_to_customer) : ''}</p><button class="btn" data-act="stage" data-id="${esc(o.id)}" data-stage="Needs review">Reopen for review</button></div>` : ''}
    <div class="contact">${tel ? `<a class="btn" href="tel:${esc(tel)}">${icon('phone')} Call</a><a class="btn" href="sms:${esc(tel)}">${icon('text')} Text</a>` : ''}${o.email ? `<a class="btn" href="mailto:${esc(o.email)}?subject=${encodeURIComponent('Your Sydney on the Farm order ' + o.id)}">${icon('mail')} Email</a>` : ''}</div>
    <dl class="facts">
      <div><dt>Phone</dt><dd>${esc(o.phone || '—')}</dd></div><div><dt>Email</dt><dd class="break">${esc(o.email || '—')}</dd></div>
      <div><dt>${o.method === 'delivery' ? 'Delivery' : 'Pickup'}</dt><dd>${esc(fmtDay(o.needed_by, true))}<br>${esc(O.locText(o, S.snap))}</dd></div>
      <div><dt>Bake by</dt><dd>${esc(fmtDay(o.bake_by, true) || '—')}</dd></div>
    </dl>
    <section class="card"><h3>Items</h3><table class="items"><tbody>${o.items.map(i => `<tr><td>${esc(O.itemLine(i))}</td><td class="muted">${i.cookies ? i.cookies + ' cookies' : ''}</td><td class="amt">${money(i.line_total)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td><b>Total</b>${o.method === 'delivery' ? '<small class="muted"> incl. delivery</small>' : ''}</td><td class="muted">${dz(o.dozens)} dozen</td><td class="amt"><b>${o.total == null ? esc(o.total_text || 'Not priced') : money(o.total)}</b></td></tr></tfoot></table>
      <div class="paidline">${o.paid ? `<span class="ok-text">${icon('check')} Paid${o.payment_method ? ' by ' + esc(o.payment_method) : ''}${o.paid_at ? ' · ' + esc(O.fmtTime(o.paid_at, CONFIG.TIMEZONE)) : ''}</span><button class="linkbtn" data-act="unpaid" data-id="${esc(o.id)}">Mark unpaid</button>` : O.isActive(o) ? `<span class="warn-text">Not paid yet</span><button class="btn" data-act="paid" data-id="${esc(o.id)}">Mark paid…</button>` : ''}</div>
      ${o.paid && (o.square_fee != null && o.square_fee !== '' || o.square_net != null && o.square_net !== '') ? `<p class="feeline">Square fee ${money(o.square_fee)} · <b>Take-home ${money(o.square_net)}</b></p>` : o.paid && String(o.payment_method || '').toLowerCase() === 'square' && !(o.square_fee != null && o.square_fee !== '') ? `<p class="feeline muted">Square fee not in yet (usually a few minutes).</p>` : ''}
      ${o.square_fee_note ? `<p class="feeline muted">${esc(o.square_fee_note)}</p>` : ''}
      ${o.payment_flag ? `<p class="feeline warn-text">${esc(o.payment_flag)}</p>` : ''}</section>
    ${o.notes ? `<section class="card"><h3>Customer’s notes</h3><p>${esc(o.notes)}</p></section>` : ''}
    ${O.isActive(o) ? `<section class="card"><h3>Packing checklist <span class="pill">${cl.done}/${cl.total}</span></h3><ul class="checks">${cl.items.map(i => checkItem(o.week, o.id, i)).join('')}</ul></section>` : ''}
    <section class="card"><h3>Your notes <small class="muted">(private, never sent)</small></h3>
      <form data-form="notes" data-id="${esc(o.id)}"><textarea name="private_notes" rows="3" maxlength="2000" placeholder="Anything to remember about this order">${esc(o.private_notes)}</textarea>
      <label class="field"><span>Note to customer <small class="muted">(added to the next email you send)</small></span><textarea name="note_to_customer" rows="2" maxlength="500">${esc(o.note_to_customer)}</textarea></label>
      <button class="btn" type="submit">Save notes</button></form></section>
    <section class="card more-actions"><h3>More</h3>
      <label class="field"><span>Move to stage</span><select data-act-change="setstage" data-id="${esc(o.id)}">${['', ...(O.isReview(o) ? [] : O.ACTIVE.filter(s => s !== (o.custom ? 'Confirmed' : 'Approved'))), 'Needs review'].map(s => `<option value="${s}" ${s === '' ? 'selected' : ''}>${s || 'Choose…'}</option>`).join('')}</select></label>
      ${O.isLive(o) && !O.DONE.includes(o.stage) ? `<button class="btn danger" data-act="cancel" data-id="${esc(o.id)}">Cancel this order…</button>` : ''}
      <p class="small muted">Emails sent: ${Object.entries(o.emails || {}).filter(([, v]) => v).map(([k]) => ({ received: '“got it”', accepted: 'confirmed + payment link', declined: 'declined', complete: 'ready', cancelled: 'cancelled' }[k])).join(', ') || 'none'}. Came from ${esc(o.source || '—')}.</p></section>
  </div>`;
}
const checkItem = (week, scope, i) => `<li><label class="check ${i.sub ? 'sub' : ''}"><input type="checkbox" data-check data-week="${esc(week)}" data-scope="${esc(scope)}" data-item="${esc(i.id)}" data-label="${esc(i.label)}" ${i.done ? 'checked' : ''}><span class="box" aria-hidden="true">${icon('check')}</span><span class="lbl">${esc(i.label)}</span></label></li>`;

/* ---------- Bake list ---------- */
function vBake() {
  const b = O.bakeList(S.snap, S.week, { includeReview: S.includeReview }), w = O.weekDays(S.snap, S.week);
  return header('Bake list', 'Bake by ' + esc(fmtDay(w.bake, true)), { tools: `<button class="iconbtn" data-act="print" aria-label="Print">${icon('print')}</button>` }) + weekBar() + `
  <div class="summary-row"><div><b>${dz(b.dozens)}</b><span>dozen</span></div><div><b>${b.cookies}</b><span>cookies</span></div><div><b>${b.orders}</b><span>orders</span></div><div class="${b.allergyOrders.length ? 'alert' : ''}"><b>${b.allergyOrders.length}</b><span>allergy notes</span></div></div>
  <label class="toggle"><input type="checkbox" data-act-change="incl-review" ${S.includeReview ? 'checked' : ''}><span></span> Include custom requests not approved yet</label>
  ${b.allergyOrders.length ? `<div class="allergy-banner">${icon('alert')}<div><b>Allergy notes this week</b><ul class="plain">${b.allergyOrders.map(o => `<li><a href="#/orders/${esc(o.id)}">${esc(o.customer)}</a>: ${esc(o.allergy)}</li>`).join('')}</ul></div></div>` : ''}
  <section class="grid bake">${b.products.map(p => `<article class="card bakecard">
    <header><h2>${esc(p.name)}</h2>${p.allergy ? `<span class="flag allergy">${icon('alert')}Allergy</span>` : ''}</header>
    <div class="bakebig"><b>${dz(p.dozens)}</b> dozen <span class="muted">· ${p.cookies} cookies</span></div>
    <ul class="breakdown">${p.orders.map(x => `<li class="${x.review ? 'tentative' : ''}"><a href="#/orders/${esc(x.id)}">${esc(x.customer)}</a><span>${esc(x.line.replace(p.name, '').replace(/^\s*[×x]?\s*/, '') || x.line)}</span><b>${x.cookies || ''}</b>${x.allergy ? `<em class="allergy-text">${icon('alert')} ${esc(x.allergy)}</em>` : ''}${x.review ? '<em class="muted">not approved yet</em>' : ''}</li>`).join('')}</ul></article>`).join('') || '<p class="empty">Nothing to bake for this week yet.</p>'}</section>`;
}

/* ---------- Checklists ---------- */
function vLists() {
  const cl = O.weekChecklist(S.snap, S.week), pct = cl.total ? Math.round(cl.done / cl.total * 100) : 0;
  const orders = O.ordersForWeek(S.snap, S.week).filter(O.isActive);
  return header('Checklist', 'Resets every order week', { tools: `<button class="btn small-btn" data-act="edit-template">Edit list</button>` }) + weekBar() + `
  <section class="card"><h2>This week <span class="pill">${cl.done}/${cl.total}</span></h2><div class="meter"><span data-w="${pct}"></span></div>
    <ul class="checks big">${cl.items.map(i => checkItem(S.week, 'week', i)).join('')}</ul></section>
  <section class="card"><h2>Packing, order by order</h2>${orders.length ? `<ul class="rows">${orders.map(o => { const c = O.orderChecklist(S.snap, o); return `<li><a class="row" href="#/orders/${esc(o.id)}"><span><b>${esc(o.customer)}</b><small>${esc(O.itemsText(o))}</small></span><span class="pill ${c.done === c.total && c.total ? 'ok' : ''}">${c.done}/${c.total}</span></a></li>`; }).join('')}</ul>` : '<p class="muted">No confirmed orders this week yet.</p>'}</section>`;
}

/* ---------- Run sheet ---------- */
function vRun() {
  const r = O.runSheet(S.snap, S.week);
  return header('Pickup & delivery', esc(fmtDay(r.pickupDay, true)), { back: wide() ? '' : '#/more', tools: `<button class="iconbtn" data-act="print" aria-label="Print">${icon('print')}</button>` }) + weekBar() + `
  ${r.groups.map(g => `<section class="card run"><header><h2>${esc(g.title)}</h2>${g.times ? `<span class="time">${esc(g.times)}</span>` : ''}<span class="pill">${g.orders.length}</span></header>
    ${g.orders.length ? `<ul class="runlist">${g.orders.map(o => { const tel = String(o.phone || '').replace(/[^\d+]/g, ''); const done = O.DONE.includes(o.stage); return `<li class="${done ? 'done' : ''}">
      <div class="who"><a href="#/orders/${esc(o.id)}"><b>${esc(o.customer)}</b></a><small>${esc(o.id)}</small>${tel ? `<a href="tel:${esc(tel)}" class="small">${esc(o.phone)}</a>` : ''}</div>
      <div class="what">${esc(O.itemsText(o))}${o.allergy ? `<em class="allergy-text">${icon('alert')} ${esc(o.allergy)}</em>` : ''}${o.method === 'delivery' && o.notes ? `<em>${esc(o.notes)}</em>` : ''}</div>
      <div class="pay">${o.paid ? `<span class="ok-text">Paid</span>` : `<span class="warn-text">Collect ${money(o.total)}</span>`}</div>
      <div class="go">${done ? `<span class="ok-text">${icon('check')} ${esc(o.stage)}</span>` : `<button class="btn ${o.stage === 'Ready' ? 'primary' : ''}" data-act="stage" data-id="${esc(o.id)}" data-stage="${o.method === 'delivery' ? 'Delivered' : 'Picked up'}">${o.method === 'delivery' ? 'Delivered' : 'Picked up'}</button>`}</div></li>`; }).join('')}</ul>` : '<p class="muted small">No orders here.</p>'}</section>`).join('')}
  ${r.count ? '' : '<p class="empty">No confirmed orders for this pickup day yet.</p>'}`;
}

/* ---------- Customers ---------- */
function vCustomers() {
  const all = O.customers(S.snap), q = (S.custQ || '').toLowerCase();
  const sel = S.arg && all.find(c => c.key === S.arg);
  if (sel && !wide()) return custDetail(sel, true);
  const list = all.filter(c => !q || [c.name, c.email, c.phone].join(' ').toLowerCase().includes(q));
  const listHtml = `<label class="search"><span class="sr">Search customers</span><input type="search" id="cq" placeholder="Search customers" value="${esc(S.custQ || '')}"></label>
    <ul class="olist">${list.map(c => `<li><a class="orow ${sel && sel.key === c.key ? 'on' : ''}" href="#/customers/${encodeURIComponent(c.key)}"><span class="o1"><b>${esc(c.name)}</b><span class="muted small">${c.orders.length} order${c.orders.length > 1 ? 's' : ''}</span></span><span class="o3"><span>Last: ${esc(fmtDay(c.last) || '—')}</span><b>${money0(c.spent)}</b></span></a></li>`).join('') || '<li class="empty small">No customers yet.</li>'}</ul>`;
  const head = header('Customers', all.length + ' people', { back: wide() ? '' : '#/more' });
  if (wide()) return head + `<div class="split"><div class="pane list">${listHtml}</div><div class="pane detail">${sel ? custDetail(sel) : '<div class="empty"><p>Pick a customer.</p></div>'}</div></div>`;
  return head + listHtml;
}
function custDetail(c, phone) {
  const tel = String(c.phone || '').replace(/[^\d+]/g, '');
  return `${phone ? header(esc(c.name), '', { back: '#/customers' }) : `<div class="dhead"><h2>${esc(c.name)}</h2></div>`}<div class="detail-body">
    <div class="contact">${tel ? `<a class="btn" href="tel:${esc(tel)}">${icon('phone')} Call</a><a class="btn" href="sms:${esc(tel)}">${icon('text')} Text</a>` : ''}${c.email ? `<a class="btn" href="mailto:${esc(c.email)}">${icon('mail')} Email</a>` : ''}</div>
    <dl class="facts"><div><dt>Orders</dt><dd>${c.orders.length}</dd></div><div><dt>Spent (confirmed)</dt><dd>${money0(c.spent)}</dd></div><div><dt>Dozens</dt><dd>${dz(c.dozens)}</dd></div><div><dt>Email</dt><dd class="break">${esc(c.email || '—')}</dd></div></dl>
    <section class="card"><h3>Order history</h3><ul class="rows">${c.orders.map(o => `<li><a class="row" href="#/orders/${esc(o.id)}"><span><b>${esc(fmtDay(o.needed_by, true))}</b><small>${esc(O.itemsText(o))}</small></span><span class="amt">${chip(o.stage)} ${money(o.total)}</span></a></li>`).join('')}</ul></section></div>`;
}

/* ---------- Sales ---------- */
function vSales() {
  const s = O.sales(S.snap);
  return header('Sales', 'By order week', { back: wide() ? '' : '#/more' }) + `
  <div class="summary-row"><div><b>${s.totals.orders}</b><span>orders</span></div><div><b>${dz(s.totals.dozens)}</b><span>dozen</span></div><div><b>${money0(s.totals.confirmed)}</b><span>confirmed</span></div><div><b>${money0(s.totals.paid)}</b><span>paid</span></div></div>
  ${s.totals.paid ? `<p class="feeline sales-fees">On paid orders: Square fees ${money0(s.totals.fees)} · <b>Take-home ${money0(s.totals.take_home)}</b>${s.totals.fee_pending ? ` · fee not in yet on ${s.totals.fee_pending}` : ''}</p>` : ''}
  <section class="card"><table class="sales"><thead><tr><th>Pickup</th><th>Orders</th><th>Dozen</th><th class="wide-only">Ordered</th><th>Confirmed</th><th>Paid</th><th class="wide-only">Fees</th><th class="wide-only">Take-home</th></tr></thead><tbody>
  ${s.weeks.map(w => `<tr><td><button class="linkbtn" data-act="week" data-week="${w.week}" data-to="#/today">${esc(fmtDay(O.weekDays(S.snap, w.week).pickup))}</button><div class="bar"><span data-w="${Math.round(w.confirmed / s.max * 100)}"></span></div></td><td>${w.orders}</td><td>${dz(w.dozens)}</td><td class="wide-only">${money0(w.ordered)}</td><td>${money0(w.confirmed)}</td><td class="ok-text">${money0(w.paid)}</td><td class="wide-only">${money0(w.fees)}</td><td class="wide-only">${money0(w.take_home)}</td></tr>`).join('')}
  </tbody></table><p class="small muted">Confirmed = orders confirmed or approved (not declined or cancelled). Delivery fees are included in totals. Square fees are what Square reported, not an estimate. Cash and e-transfer have no Square fee, so they count in full toward take-home.</p></section>`;
}

/* ---------- Menu & settings ---------- */
const meName = () => (S.snap && S.snap.me && S.snap.me.user && S.snap.me.user.name) || api.auth.user() || 'you';
function vMenu() {
  const st = S.snap.settings || {}, prods = (S.snap.products || []).filter(p => p.availability !== 'hidden' || p.cookie);
  const avail = [['available', 'Available'], ['seasonal', 'Seasonal'], ['coming-soon', 'Coming soon'], ['hidden', 'Hidden']];
  const devs = S.devices;
  return header('Settings', '', { back: wide() ? '' : '#/more' }) + `
  <section class="card"><h2>Ordering</h2><form data-form="settings" class="stack">
    <label class="toggle big"><input type="checkbox" name="ORDERS_PAUSED" ${st.ORDERS_PAUSED === true ? 'checked' : ''}><span></span> Pause ordering <small class="muted">(closes the website and app until you switch it back)</small></label>
    <div class="row2"><label class="field"><span>Weekly quota (dozen)</span><input name="WEEKLY_QUOTA_DOZENS" type="number" inputmode="decimal" min="0" max="500" step="0.5" value="${esc(st.WEEKLY_QUOTA_DOZENS)}"></label>
    <label class="field"><span>Pickup day</span><select name="PICKUP_DAY">${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => `<option ${st.PICKUP_DAY === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
    <label class="field"><span>Square payment link</span><input name="SQUARE_PAYMENT_LINK" type="url" inputmode="url" value="${esc(st.SQUARE_PAYMENT_LINK)}" placeholder="https://square.link/…"></label>
    <fieldset class="spots"><legend>Pickup spots</legend>${(S.snap.pickup_spots || []).map((s, i) => spotRow(s, i)).join('')}<div id="newspots"></div><button type="button" class="linkbtn" data-act="add-spot">+ Add a pickup spot</button></fieldset>
    <label class="field"><span>Pickup note on the order form</span><input name="PICKUP_NOTE" maxlength="200" value="${esc(st.PICKUP_NOTE)}"></label>
    <label class="field"><span>Note above “What’s baking this week” (optional)</span><input name="THIS_WEEK_NOTE" maxlength="200" value="${esc(st.THIS_WEEK_NOTE)}"></label>
    <label class="field"><span>Banner on the website and app (optional)</span><input name="ANNOUNCEMENT" maxlength="300" value="${esc(st.ANNOUNCEMENT || '')}" placeholder="Away Dec 21 to 27, back for New Year!"></label>
    <div class="row2"><label class="field"><span>Weeks customers can book ahead</span><input name="ADVANCE_WEEKS" type="number" min="1" max="12" step="1" value="${esc(st.ADVANCE_WEEKS || 1)}"></label>
    <label class="field"><span>Orders close (day)</span><select name="ORDER_CLOSE_DAY">${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => `<option ${st.ORDER_CLOSE_DAY === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <label class="field"><span>at (24 h)</span><input name="ORDER_CLOSE_TIME" maxlength="5" value="${esc(st.ORDER_CLOSE_TIME || '23:59')}" pattern="[0-2]?[0-9]:[0-5][0-9]"></label></div>
    <div class="row2"><label class="field"><span>Delivery fee, Devon / Spruce Grove ($)</span><input name="DELIVERY_FEE_DEVON_SPRUCE" inputmode="decimal" value="${esc(st.DELIVERY_FEE_DEVON_SPRUCE)}"></label>
    <label class="field"><span>Free delivery over ($)</span><input name="FREE_DELIVERY_OVER" inputmode="decimal" value="${esc(st.FREE_DELIVERY_OVER)}"></label>
    <label class="field"><span>Batches: extra %</span><input name="BATCH_EXTRA_PERCENT" type="number" min="0" max="100" value="${esc(st.BATCH_EXTRA_PERCENT || 0)}"></label></div>
    <button class="btn primary" type="submit">Save ordering settings</button></form></section>
  <section class="card"><h2>Products, photos &amp; specials</h2><p class="small muted">Add new products, change descriptions, upload photos and set up limited-time specials.</p><a class="btn" href="#/products">Open Products</a> <a class="btn" href="#/weeks">Weeks: pause or change stock</a></section>
  <section class="card"><h2>Quick prices</h2><p class="small muted">Prices are only what you type here. Leave a price blank and customers see “Pricing coming soon”.</p>
    <ul class="prods">${prods.map(p => `<li><form data-form="product" data-id="${esc(p.id)}" class="prod">
      <div class="pname"><b>${esc(p.name)}</b><small class="muted">${p.orderable ? 'Customers can order' : 'Not orderable now'}</small></div>
      <label class="field"><span>Shows as</span><select name="availability">${avail.map(([v, t]) => `<option value="${v}" ${p.availability === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${p.availability === 'seasonal' ? `<label class="toggle"><input type="checkbox" name="in_season" ${p.in_season ? 'checked' : ''}><span></span> In season now</label>` : ''}
      ${p.cookie ? `<label class="field price"><span>Half dozen</span><input name="half_price" inputmode="decimal" placeholder="No price yet" value="${p.half_price == null ? '' : p.half_price.toFixed(2)}"></label>
      <label class="field price"><span>Dozen</span><input name="dozen_price" inputmode="decimal" placeholder="No price yet" value="${p.dozen_price == null ? '' : p.dozen_price.toFixed(2)}"></label>` : ''}
      <button class="btn" type="submit">Save</button></form></li>`).join('')}</ul></section>
  <section class="card"><h2>Checklist</h2><p class="small muted">Change the weekly list and the per-order packing list.</p><button class="btn" data-act="edit-template">Edit checklists</button></section>
  <section class="card"><h2>Signed in as ${esc(meName())}</h2><p class="small muted">These are ${esc(meName())}’s phones, iPads and computers that are signed in to On the Farm Management.</p>
    ${devs ? `<ul class="rows">${devs.map(d => `<li class="row"><span><b>${esc(d.name)}${d.this_device ? ' (this one)' : ''}</b><small>Signed in ${esc(O.fmtTime(d.created, CONFIG.TIMEZONE))} · last used ${esc(O.fmtTime(d.last_used, CONFIG.TIMEZONE))}</small></span><button class="btn danger" data-act="revoke" data-dev="${esc(d.id)}">Sign out</button></li>`).join('')}</ul>` : `<button class="btn" data-act="devices">Show my devices</button>`}
    <p class="small muted">To add a device, open On the Farm Management on it and type your personal code. If a phone is lost, sign it out here (or from the Sheet: Sydney on the Farm › On the Farm Management: signed-in devices), and ask for a new code if you think someone saw it.</p>
    <button class="btn" data-act="signout">Sign out this device</button></section>
  <p class="small muted center">On the Farm Management ${esc(S.snap.version || '')} · ${esc(meName())} · ${esc((api.auth.device() || {}).name || '')}</p>`;
}
const spotRow = (s, i) => `<div class="spot" data-spot><input type="hidden" name="spot_id" value="${esc(s.id)}"><label class="field"><span>Place</span><input name="spot_label" value="${esc(s.label)}" maxlength="80" required></label><label class="field"><span>Times</span><input name="spot_times" value="${esc(s.times)}" maxlength="60"></label><button type="button" class="iconbtn" data-act="del-spot" aria-label="Remove ${esc(s.label)}">${icon('x')}</button></div>`;

/* ---------- More (phone) ---------- */
function vMore() {
  return header('More') + `<nav class="morelist" aria-label="More">${[['lists', 'Checklist'], ['run', 'Pickup & delivery run sheet'], ['weeks', 'Weeks: book ahead, pause, stock'], ['products', 'Products, photos & specials'], ['recipes', 'Recipes'], ['customers', 'Customers'], ['sales', 'Sales by week'], ['stats', 'Stats: website visits & orders']].concat(canBooks() ? [['books', 'Books: receipts & expenses']] : []).concat([['menu', 'Settings'], ['add', 'Add a phone order']]).map(([v, t]) => `<a href="#/${v}" class="row">${icon(v === 'add' ? 'plus' : v)}<span><b>${t}</b></span>${icon('next')}</a>`).join('')}</nav>
  <p class="small muted center">Signed in as ${esc(meName())} on ${esc((api.auth.device() || {}).name || 'this device')}. <button class="linkbtn" data-act="signout">Sign out this device</button></p>`;
}

/* ---------- Add a phone order ---------- */
function vAdd() {
  const prods = (S.snap.products || []).filter(p => p.orderable), w = O.weekDays(S.snap, S.snap.current_week);
  const pickup = S.snap.today > w.pickup ? O.addDays(w.pickup, 7) : w.pickup;
  return header('Add a phone order', 'For orders by phone, text or in person', { back: '#/orders' }) + `
  <form data-form="add" class="card stack addform" autocomplete="off">
    <div class="row2"><label class="field"><span>Name</span><input name="name" required maxlength="100" autocomplete="off"></label><label class="field"><span>Phone</span><input name="phone" type="tel" inputmode="tel" maxlength="40"></label></div>
    <label class="field"><span>Email <small class="muted">(optional; needed to email the payment link)</small></span><input name="email" type="email" inputmode="email" maxlength="254"></label>
    <div class="row2"><label class="field"><span>Date</span><input name="date" type="date" required value="${pickup}"></label>
    <label class="field"><span>Pickup or delivery</span><select name="where">${(S.snap.pickup_spots || []).map(s => `<option value="pickup:${esc(s.id)}">Pickup: ${esc(s.label)} (${esc(s.times)})</option>`).join('')}${(S.snap.delivery_areas || []).map(a => `<option value="delivery:${esc(a.id)}">Delivery: ${esc(a.label)}</option>`).join('')}</select></label></div>
    <fieldset><legend>Cookies</legend><table class="additems"><thead><tr><th>Cookie</th><th>Half dozen</th><th>Dozen</th></tr></thead><tbody>
      ${prods.map(p => `<tr><td>${esc(p.name.replace(/ cookies$/i, ''))}<small class="muted">${p.half_price != null ? money(p.half_price) + ' / ' + money(p.dozen_price) : 'price to be confirmed'}</small></td>${['half-dozen', 'dozen'].map(opt => p.options.some(o => o.id === opt) ? `<td><div class="stepper-in"><button type="button" class="iconbtn" data-act="qty" data-d="-1" aria-label="One less">−</button><input name="q:${esc(p.id)}:${opt}" type="number" inputmode="numeric" min="0" max="20" value="0" aria-label="${esc(p.name)} ${opt}"><button type="button" class="iconbtn" data-act="qty" data-d="1" aria-label="One more">+</button></div></td>` : '<td></td>').join('')}</tr>`).join('')}
    </tbody></table></fieldset>
    <label class="field"><span>Allergy note</span><input name="allergy" maxlength="500"></label>
    <label class="field"><span>Customer notes</span><textarea name="notes" rows="2" maxlength="1000"></textarea></label>
    <label class="field"><span>Your private notes</span><textarea name="private_notes" rows="2" maxlength="2000"></textarea></label>
    <label class="toggle"><input type="checkbox" name="email_customer" checked><span></span> Email the confirmation with the total and Square link (if there is an email)</label>
    <p class="small muted">Phone orders skip the order window and the weekly quota, so check the dozens on Today first.</p>
    <button class="btn primary big" type="submit">Add order</button><p class="err" id="add-err" role="alert"></p></form>`;
}

/* ---------- sheets (dialogs) ---------- */
function openSheet(title, body, onSubmit) {
  const el = $('#sheet');
  el.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><header><h2 id="sheet-t">${title}</h2><button class="iconbtn" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header><form id="sheet-form" class="stack">${body}</form></div>`;
  el.hidden = false; S.sheetSubmit = onSubmit;
  setTimeout(() => { const f = el.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select,button[type=submit]'); f && f.focus(); }, 30);
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; S.sheetSubmit = null; }
const emailToggle = (o, label) => o.email ? `<label class="toggle"><input type="checkbox" name="notify" checked><span></span> ${label}</label>` : `<p class="small muted">No email address on this order, so nothing is emailed. Let ${esc(o.customer.split(' ')[0])} know yourself.</p>`;
function stageSheet(o, stage) {
  if (stage === 'Ready') return openSheet('Ready for pickup?', `<p>${esc(o.customer)} · ${esc(O.itemsText(o))}</p>${emailToggle(o, 'Email them that it’s ready')}<button class="btn primary big" type="submit">Mark ready</button>`, f => doStage(o, 'Ready', { notify: !!(f.notify && f.notify.checked) }));
  if (stage === 'Paid') return paidSheet(o);
  return doStage(o, stage, {});
}
function paidSheet(o) {
  openSheet('Mark paid', `<p>${esc(o.customer)} · <b>${money(o.total)}</b></p><label class="field"><span>Paid by</span><select name="method"><option>Square</option><option>Cash</option><option>Other</option></select></label><button class="btn primary big" type="submit">Mark paid</button>`,
    f => run(() => api.mutate('markPaid', { order_id: o.id, paid: true, payment_method: f.method.value }, 'Mark ' + o.id + ' paid'), 'Marked paid.'));
}
function reasonSheet(o, kind) {
  const decline = kind === 'Declined';
  openSheet(decline ? 'Decline this request?' : 'Cancel this order?', `<p>${esc(o.customer)} · ${esc(O.itemsText(o))}</p>
    <label class="field"><span>Reason for ${esc(o.customer.split(' ')[0])} <small class="muted">(optional, goes in the email)</small></span><textarea name="reason" rows="3" maxlength="500">${esc(o.note_to_customer)}</textarea></label>
    ${emailToggle(o, decline ? 'Email the polite decline' : 'Email them that it’s cancelled')}
    <button class="btn ${decline ? 'primary' : 'danger'} big" type="submit">${decline ? 'Decline request' : 'Cancel order'}</button>`,
    f => doStage(o, kind, { reason: f.reason.value, notify: !!(f.notify && f.notify.checked) }));
}
function templateSheet() {
  const t = S.snap.checklists.template, list = (k, items) => `<fieldset class="tpl" data-list="${k}"><legend>${k === 'week' ? 'Weekly checklist' : 'Packing checklist (each order)'}</legend>${items.map(i => tplRow(i)).join('')}<button type="button" class="linkbtn" data-act="tpl-add" data-list="${k}">+ Add a step</button></fieldset>`;
  openSheet('Edit checklists', list('week', t.week) + list('order', t.order) + '<p class="small muted">“Bake each cookie on the bake list” turns into one line per cookie. Ticks reset every order week.</p><button class="btn primary big" type="submit">Save checklists</button>', f => {
    const read = k => [...f.querySelectorAll(`[data-list="${k}"] [data-tpl]`)].map(r => ({ id: r.querySelector('[name=id]').value, label: r.querySelector('[name=label]').value })).filter(x => x.label.trim());
    return run(() => api.call('saveTemplate', { week: read('week'), order: read('order') }), 'Checklists saved.');
  });
}
const tplRow = i => `<div class="tplrow" data-tpl><input type="hidden" name="id" value="${esc(i.id || '')}"><input name="label" value="${esc(i.label || '')}" maxlength="160" aria-label="Step"><button type="button" class="iconbtn" data-act="tpl-up" aria-label="Move up">↑</button><button type="button" class="iconbtn" data-act="tpl-del" aria-label="Remove">${icon('x')}</button></div>`;

/* ---------- actions ---------- */
async function run(fn, okMsg) {
  try { const r = await fn(); if (r && r.snapshot) S.snap = r.snapshot; closeSheet(); render(); toast(r && r.queued ? 'Saved on this device. It will be sent when you’re back online.' : (r && r.message) || okMsg); return r; }
  catch (e) { toast(e.message, true); if (e.code === 'unauthorized') showPair('This device was signed out. Sign in again with your personal code.'); return null; }
}
const doStage = (o, stage, extra) => run(() => api.mutate('setStage', Object.assign({ order_id: o.id, stage }, extra), stage + ': ' + o.id), stage === 'Needs review' ? 'Moved back to review.' : 'Marked ' + stage.toLowerCase() + '.');
const findOrder = id => (S.snap.orders || []).find(o => o.id === id);
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg || ''; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(S.tt); S.tt = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 3500); }

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, o = el.dataset.id && findOrder(el.dataset.id);
  if (el.tagName === 'A' && a !== 'filter') return;
  if (a === 'filter') { S.filters.status = el.dataset.status; if (el.tagName !== 'A') { e.preventDefault(); render(); } return; }
  e.preventDefault();
  if (a === 'pair-safari') { allowSafariPair = true; if (pairCodeFromLocation()) takePairCode(); return showPair(); }
  if (a === 'refresh') { if (S.view === 'stats') St.load(true); return refresh(true); }
  if (a === 'week') { S.week = el.dataset.week; S.filters.week = 'current'; if (el.dataset.to) go(el.dataset.to); return render(); }
  if (a === 'approve' && o) return doStage(o, o.custom ? 'Approved' : 'Confirmed', { notify: true });
  if (a === 'decline' && o) return reasonSheet(o, 'Declined');
  if (a === 'cancel' && o) return reasonSheet(o, 'Cancelled');
  if (a === 'stage' && o) return stageSheet(o, el.dataset.stage);
  if (a === 'paid' && o) return paidSheet(o);
  if (a === 'unpaid' && o) return run(() => api.mutate('markPaid', { order_id: o.id, paid: false }, 'Mark ' + o.id + ' unpaid'), 'Marked not paid.');
  if (a === 'print') return window.print();
  if (a === 'close-sheet') return closeSheet();
  if (a === 'edit-template') return templateSheet();
  if (a === 'tpl-add') { el.insertAdjacentHTML('beforebegin', tplRow({})); el.previousElementSibling.querySelector('[name=label]').focus(); return; }
  if (a === 'tpl-del') return el.closest('[data-tpl]').remove();
  if (a === 'tpl-up') { const r = el.closest('[data-tpl]'), p = r.previousElementSibling; if (p && p.matches('[data-tpl]')) r.parentNode.insertBefore(r, p); return; }
  if (a === 'add-spot') { $('#newspots').insertAdjacentHTML('beforeend', spotRow({ id: '', label: '', times: '' })); return; }
  if (a === 'del-spot') { if ($$('[data-spot]').length > 1) el.closest('[data-spot]').remove(); else toast('Keep at least one pickup spot.', true); return; }
  if (a === 'qty') { const i = el.parentNode.querySelector('input'); i.value = Math.max(0, Math.min(20, (+i.value || 0) + +el.dataset.d)); return; }
  if (a === 'devices') { const r = await run(() => api.call('devices'), ''); if (r) { S.devices = r.result; render(); } return; }
  if (a === 'revoke') { if (!confirm('Sign this device out? It will need your personal code to sign in again.')) return; const r = await run(() => api.call('revoke', { device_id: el.dataset.dev }), 'Signed out.'); if (r) { if (!api.auth.token()) return showPair('Signed out.'); S.devices = r.result.devices; render(); } return; }
  if (a === 'signout') { if (!confirm('Sign out this device? Its saved orders are removed from it too.')) return; const dev = api.auth.device(); try { await api.call('revoke', { device_id: dev && dev.id }); } catch { /* still clear locally */ } api.auth.clear(); return showPair('Signed out.'); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.matches('[data-check]')) {
    const args = { week: el.dataset.week, scope: el.dataset.scope, item_id: el.dataset.item, label: el.dataset.label, done: el.checked };
    api.mutate('check', args, 'Checklist: ' + el.dataset.label).then(r => { if (r.snapshot) S.snap = r.snapshot; if (r.queued) toast('Saved on this device. It will be sent when you’re back online.'); render(); }).catch(err => { el.checked = !el.checked; toast(err.message, true); });
    return;
  }
  if (el.dataset.filter) { S.filters[el.dataset.filter] = el.value; return render(); }
  if (el.dataset.actChange === 'incl-review') { S.includeReview = el.checked; return render(); }
  if (el.dataset.actChange === 'setstage' && el.value) { const o = findOrder(el.dataset.id), st = el.value; el.value = ''; if (st === 'Ready' || st === 'Paid') return stageSheet(o, st); return doStage(o, st, { notify: false }); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.filters.q = e.target.value; clearTimeout(S.qt); S.qt = setTimeout(() => { const pos = e.target.selectionStart; render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); }
  if (e.target.id === 'cq') { S.custQ = e.target.value; clearTimeout(S.qt); S.qt = setTimeout(() => { render(); const q = $('#cq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); }
});
document.addEventListener('submit', async e => {
  const f = e.target; e.preventDefault();
  const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'sheet-form') { if (S.sheetSubmit) await S.sheetSubmit(f.elements); return; }
    if (f.dataset.pform) return;            // platform.js handles these
    const kind = f.dataset.form;
    if (kind === 'pair') {
      const err = $('#pair-err'); err.textContent = '';
      try { await api.pair(f.code.value, f.name.value); sessionStorage.removeItem('sk_pair'); sessionStorage.removeItem('sk_pair_who'); clearPairFromLocation(); showApp(); location.hash = '#/today'; S.snap = null; await refresh(false); }
      catch (x) { err.textContent = x.message; }
      return;
    }
    if (kind === 'notes') return await run(() => api.mutate('updateOrder', { order_id: f.dataset.id, private_notes: f.private_notes.value, note_to_customer: f.note_to_customer.value }, 'Notes for ' + f.dataset.id), 'Notes saved.');
    if (kind === 'product') {
      const args = { product_id: f.dataset.id, availability: f.availability.value };
      if (f.in_season) args.in_season = f.in_season.checked;
      if (f.half_price) { args.half_price = f.half_price.value.trim(); args.dozen_price = f.dozen_price.value.trim(); }
      return await run(() => api.call('updateProduct', args), 'Saved.');
    }
    if (kind === 'settings') {
      const spots = [...f.querySelectorAll('[data-spot]')].map(r => ({ id: r.querySelector('[name=spot_id]').value, label: r.querySelector('[name=spot_label]').value, times: r.querySelector('[name=spot_times]').value }));
      const extra = {}; ['ANNOUNCEMENT', 'ADVANCE_WEEKS', 'ORDER_CLOSE_DAY', 'ORDER_CLOSE_TIME', 'DELIVERY_FEE_DEVON_SPRUCE', 'FREE_DELIVERY_OVER', 'BATCH_EXTRA_PERCENT'].forEach(k => { if (f[k]) extra[k] = f[k].value.trim(); });
      return await run(() => api.call('updateSettings', Object.assign({ ORDERS_PAUSED: f.ORDERS_PAUSED.checked, WEEKLY_QUOTA_DOZENS: Number(f.WEEKLY_QUOTA_DOZENS.value), PICKUP_DAY: f.PICKUP_DAY.value, SQUARE_PAYMENT_LINK: f.SQUARE_PAYMENT_LINK.value.trim(), PICKUP_NOTE: f.PICKUP_NOTE.value, THIS_WEEK_NOTE: f.THIS_WEEK_NOTE.value, PICKUP_SPOTS: spots }, extra)), 'Settings saved.');
    }
    if (kind === 'add') {
      const items = [...f.querySelectorAll('input[name^="q:"]')].filter(i => +i.value > 0).map(i => { const [, pid, opt] = i.name.split(':'); return { product_id: pid, option_id: opt, quantity: +i.value }; });
      const err = $('#add-err'); if (!items.length) { err.textContent = 'Add at least one box of cookies.'; return; }
      const [method, where] = f.where.value.split(':');
      const r = await run(() => api.call('addOrder', { customer: { name: f.name.value, phone: f.phone.value, email: f.email.value }, pickup: { requested_date: f.date.value, method, location: method === 'pickup' ? where : null, delivery_area: method === 'delivery' ? where : null }, items, allergy_note: f.allergy.value, notes: f.notes.value, private_notes: f.private_notes.value, email_customer: f.email_customer.checked }), 'Order added.');
      if (r) go('#/orders/' + r.result.order_id);
    }
  } finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
});
/* widths of meters and bars are set here (no inline styles, so the strict Content-Security-Policy holds) */
new MutationObserver(() => $$('[data-w]').forEach(s => { s.style.width = s.dataset.w + '%'; })).observe(document.body, { childList: true, subtree: true });

if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') { navigator.serviceWorker && navigator.serviceWorker.register('sw.js').catch(() => {}); }
P.init({ S, api, O, icon, header, weekBar, run, toast, openSheet, closeSheet, render, go, wide });
Bk.init({ S, api, O, icon, header, run, toast, openSheet, closeSheet, render, go, wide });     // BOOKS HOOK
St.init({ S, api, O, icon, header, toast, render, go, wide });
boot();
