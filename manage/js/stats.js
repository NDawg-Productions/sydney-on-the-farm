/* Stats: the last 30 days of website visits (Google Analytics) next to the orders actually in the Orders sheet.
 * The numbers come from the order system ("stats" action), which asks Google Analytics and caches the answer for about an hour.
 * Nothing about customers is shown here: only totals. */
import { CONFIG } from './config.js';
let C = null;                        // shared helpers from app.js: S, api, O, icon, header, render, toast, wide
export function init(ctx) { C = ctx; }
const esc = s => C.O.esc(s);
const ST = { status: 'idle', data: null, err: null, at: 0, loading: false };   // kept in memory only (never saved on the device)
const n = v => Number(v || 0).toLocaleString('en-CA');

export async function load(force) {
  if (ST.loading) return; ST.loading = true; C.render();
  try {
    const r = await C.api.call('stats', force ? { refresh: true } : {});
    ST.data = r.result || null; ST.err = null; ST.status = 'done';
  } catch (e) {
    ST.err = e; ST.status = 'error';
  }
  ST.at = Date.now(); ST.loading = false; C.render();
}
const stale = () => !ST.loading && (ST.status === 'idle' || Date.now() - ST.at > 60000);

/* "Nov 12 to Dec 11" */
function rangeText(r) { return r ? C.O.fmtDay(r.start).replace(/^\w+ /, '') + ' to ' + C.O.fmtDay(r.end).replace(/^\w+ /, '') : ''; }

function ordersCard(o, withTitle) {
  if (!o) return '';
  return `<section class="card statscard">${withTitle ? '<h2>Orders in your Sheet</h2>' : ''}
    <p class="statbig"><b>${n(o.received)}</b> <span>order${o.received === 1 ? '' : 's'} received</span></p>
    <p class="small muted">${n(o.online)} from the website and app${o.by_hand ? ` · ${n(o.by_hand)} by phone or in person` : ''}</p>
    <p class="small muted">${n(o.confirmed)} confirmed${o.needs_review ? ` · ${n(o.needs_review)} waiting for review` : ''}${o.declined_or_cancelled ? ` · ${n(o.declined_or_cancelled)} declined or cancelled` : ''}</p></section>`;
}
function compareText(d) {
  const ga = d.ga.order_submitted, sheet = d.orders.online;
  let t;
  if (!ga && !sheet) t = 'No website or app orders in these 30 days yet.';
  else if (ga === sheet) t = 'The website count and the Sheet match.';
  else if (ga < sheet) t = 'Google Analytics counted fewer orders than the Sheet. That can happen when someone blocks tracking (some browsers and ad blockers do), or ordered before tracking started.';
  else t = 'Google Analytics counted more order requests than the Sheet has. Some may have been sent twice or didn’t go through.';
  return t + ' The Sheet is the real count; Google Analytics is a guide.';
}
function bars(rows, key, label, max) {
  return `<table class="sales statrows"><tbody>${rows.map(r => `<tr><td>${esc(label(r))}<div class="bar"><span data-w="${max ? Math.max(2, Math.round(r[key] / max * 100)) : 0}"></span></div></td><td class="num">${n(r[key])}</td></tr>`).join('')}</tbody></table>`;
}
const SRC = { 'Direct': 'Typed the address or used a bookmark', 'Organic Search': 'Google or other search', 'Organic Social': 'Facebook, Instagram or other social', 'Paid Social': 'Paid social', 'Referral': 'Links from other websites', 'Email': 'Email', 'Unassigned': 'Not known' };
const DEV = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet' };

function stateCard(d) {
  return `<section class="card statstate"><h2>${d.state === 'no_data' ? 'No data yet' : 'Stats aren’t ready'}</h2><p>${esc(d.message)}</p>
    ${d.state === 'no_data' ? `<p class="small muted">Visits show up here within a day. ${trackingNote(d)}</p>` : '<p class="small muted">Your orders are still counted below.</p>'}
    ${d.detail ? `<p class="small muted">Google said: ${esc(d.detail)}</p>` : ''}</section>`;
}
function trackingNote(d) {
  return d.tracking_since && d.range && d.range.start < d.tracking_since ? `Google Analytics only started counting on ${esc(C.O.fmtDay(d.tracking_since, true).replace(/^\w+ /, ''))}, so earlier days show nothing.` : '';
}
function errorCard() {
  const e = ST.err, code = e && e.code;
  const msg = code === 'network' ? 'Couldn’t reach the order system. Check the connection and tap the refresh button.'
    : code === 'unknown_op' ? 'Stats aren’t available yet: the order system still needs its update.'
    : code === 'forbidden' ? 'Your code doesn’t include Stats.' : (e && e.message) || 'Something went wrong.';
  return `<section class="card statstate"><h2>Stats aren’t ready</h2><p>${esc(msg)}</p></section>`;
}

export function vStats() {
  if (stale()) setTimeout(() => load(false), 0);
  const d = ST.data, back = C.wide() ? '' : '#/more';
  const head = C.header('Stats', d && d.range ? 'Last 30 days · ' + rangeText(d.range) : 'Last 30 days', { back });
  if (ST.status === 'idle' || (ST.loading && !d)) return head + '<section class="card"><div class="spinner" aria-hidden="true"></div><p class="center muted">Loading stats…</p></section>';
  if (ST.status === 'error' && !d) return head + errorCard();
  if (!d) return head;
  const foot = `<p class="small muted center">${d.fetched_at ? 'Google Analytics numbers as of ' + esc(C.O.fmtTime(d.fetched_at, CONFIG.TIMEZONE).replace(/\.$/, '')) + ' (they refresh about once an hour).' : ''} ${ST.status === 'error' ? 'Couldn’t update just now.' : ''}</p>`;
  if (d.state !== 'ok' || !d.ga) return head + stateCard(d) + ordersCard(d.orders, true) + foot;
  const g = d.ga, o = d.orders, maxP = Math.max(1, ...g.top_pages.map(p => p.views)), maxS = Math.max(1, ...g.sources.map(s => s.sessions)), maxD = Math.max(1, ...g.devices.map(s => s.visitors));
  return head + `
  <div class="summary-row" aria-label="Last 30 days at a glance">
    <div><b>${n(g.visitors)}</b><span>visitors</span></div><div><b>${n(g.page_views)}</b><span>page views</span></div>
    <div><b>${n(g.order_submitted)}</b><span>orders sent</span></div><div><b>${n(o.received)}</b><span>orders in Sheet</span></div></div>
  ${trackingNote(d) ? `<p class="small muted">${trackingNote(d)}</p>` : ''}
  <section class="card statscard"><h2>Website count vs. your Sheet</h2>
    <div class="statcompare"><div><b>${n(g.order_submitted)}</b><span>orders sent from the website and app<br><small class="muted">counted by Google Analytics</small></span></div>
    <div><b>${n(o.online)}</b><span>website and app orders in the Sheet${o.by_hand ? `<br><small class="muted">plus ${n(o.by_hand)} by phone or in person</small>` : ''}</span></div></div>
    <p class="small">${esc(compareText(d))}</p>
    <p class="small muted">${n(o.confirmed)} confirmed${o.needs_review ? ` · ${n(o.needs_review)} waiting for review` : ''}${o.declined_or_cancelled ? ` · ${n(o.declined_or_cancelled)} declined or cancelled` : ''}</p></section>
  <section class="card"><h2>Top pages</h2>${g.top_pages.length ? bars(g.top_pages, 'views', p => p.name, maxP) : '<p class="muted">No page views yet.</p>'}</section>
  <div class="statsgrid">
    <section class="card"><h2>Where visits come from</h2>${g.sources.length ? bars(g.sources, 'sessions', s => SRC[s.name] || s.name, maxS) : '<p class="muted">Nothing yet.</p>'}</section>
    <section class="card"><h2>Phone or computer</h2>${g.devices.length ? bars(g.devices, 'visitors', s => DEV[s.name] || s.name, maxD) : '<p class="muted">Nothing yet.</p>'}</section>
  </div>${foot}`;
}
