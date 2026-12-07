/* On the Farm Management: pure view logic (no DOM). Shared by the app and the Node tests. */
export const ACTIVE = ['Confirmed', 'Approved', 'Paid', 'Baked', 'Packed', 'Ready', 'Picked up', 'Delivered'];
export const DONE = ['Picked up', 'Delivered'];
export const STAGE_STEPS = ['Confirmed', 'Paid', 'Baked', 'Packed', 'Ready', 'Done'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => n == null || !isFinite(n) ? '—' : '$' + Number(n).toFixed(2);
export const money0 = n => n == null || !isFinite(n) ? '—' : '$' + (Math.round(n * 100) / 100).toLocaleString('en-CA', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
export const round2 = n => Math.round(n * 100) / 100;
export const dz = n => { const x = Math.round((n || 0) * 100) / 100; return (x === 0.5 ? '½' : Number.isInteger(x) ? String(x) : (Math.floor(x) ? Math.floor(x) : '') + (Math.abs(x - Math.floor(x) - 0.5) < 1e-9 ? '½' : '.' + String(x).split('.')[1])) ; };
export function parseYmd(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; }
export function ymd(d) { return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
export function addDays(s, n) { const d = parseYmd(s); if (!d) return ''; d.setUTCDate(d.getUTCDate() + n); return ymd(d); }
export function fmtDay(s, long) { const d = parseYmd(s); if (!d) return ''; return (long ? DAYS_LONG : DAYS)[d.getUTCDay()] + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
export function fmtTime(iso, tz = 'America/Edmonton') { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return d.toLocaleString('en-CA', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
export function weekDays(snap, week) {
  const openDow = snap.open_dow == null ? 5 : snap.open_dow, pickupDow = snap.pickup_dow == null ? 4 : snap.pickup_dow;
  const pickup = addDays(week, (pickupDow - openDow + 7) % 7 || 7);
  const closeDow = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 }[(snap.settings || {}).ORDER_CLOSE_DAY] ?? 2;
  return { open: week, close: addDays(week, (closeDow - openDow + 7) % 7), bake: addDays(pickup, -(snap.bake_days_before ?? 1)), pickup };
}
export const weekLabel = (snap, week) => { const w = weekDays(snap, week); return 'Orders ' + fmtDay(w.open) + '–' + fmtDay(w.close) + ' · pickup ' + fmtDay(w.pickup); };
export const weekShort = (snap, week) => 'Pickup ' + fmtDay(weekDays(snap, week).pickup);

export const isActive = o => ACTIVE.includes(o.stage);
export const isReview = o => o.stage === 'Needs review';
export const isLive = o => isActive(o) || isReview(o);
export const isConfirmed = o => isActive(o);
export function stageClass(stage) { return 'st-' + String(stage || '').toLowerCase().replace(/[^a-z]+/g, '-'); }
export function nextStage(o) {
  if (!isActive(o)) return null;
  const s = o.stage;
  if (s === 'Confirmed' || s === 'Approved') return o.paid ? 'Baked' : 'Paid';
  if (s === 'Paid') return 'Baked';
  if (s === 'Baked') return 'Packed';
  if (s === 'Packed') return 'Ready';
  if (s === 'Ready') return o.method === 'delivery' ? 'Delivered' : 'Picked up';
  return null;
}
export const NEXT_LABEL = { Paid: 'Mark paid', Baked: 'Mark baked', Packed: 'Mark packed', Ready: 'Ready for pickup', 'Picked up': 'Picked up', Delivered: 'Delivered' };
export function stepIndex(o) { const s = o.stage === 'Approved' ? 'Confirmed' : DONE.includes(o.stage) ? 'Done' : o.stage; return STAGE_STEPS.indexOf(s); }

export function ordersForWeek(snap, week) { return (snap.orders || []).filter(o => o.week === week); }
export function weeksWithOrders(snap) {
  const s = new Set((snap.orders || []).map(o => o.week).filter(Boolean)); s.add(snap.current_week);
  return [...s].sort().reverse();
}
export function itemLine(i) {
  const opt = i.option ? ` (${i.option.replace(/\s*\(.*\)$/, '')})` : (i.dozens ? ` (${dz(i.dozens)} dozen)` : '');
  return `${i.option ? i.quantity + ' × ' : ''}${i.name.replace(/ cookies$/i, '')}${opt}`;
}
export const itemsText = o => (o.items || []).map(itemLine).join(', ');
export const locText = (o, snap) => {
  if (o.method === 'delivery') return 'Delivery' + (o.pickup_location ? ': ' + o.pickup_location : '');
  const sp = (snap.pickup_spots || []).find(s => s.id === o.pickup_id);
  return sp ? `${sp.label}, ${sp.times}` : (o.pickup_location || 'Pickup (spot not chosen)');
};


/* Square fees come from the Sheet (filled in from Square, never estimated). Cash / e-transfer / open-link payments have no fee. */
function isSquarePaid_(o) { return o && o.paid && String(o.payment_method || '').toLowerCase() === 'square'; }
function hasSquareFee_(o) { return o && o.square_fee != null && o.square_fee !== ''; }
export function squareFeeTotals_(paidOrders) {
  const list = paidOrders || [];
  const fees = round2(list.reduce((n, o) => n + (hasSquareFee_(o) ? Number(o.square_fee) || 0 : 0), 0));
  const pending = list.filter(o => isSquarePaid_(o) && !hasSquareFee_(o)).length;
  const take_home = round2(list.reduce((n, o) => {
    if (hasSquareFee_(o) && o.square_net != null && o.square_net !== '') return n + (Number(o.square_net) || 0);
    if (isSquarePaid_(o) && !hasSquareFee_(o)) return n;          // don't guess; leave it out of take-home until Square reports the fee
    return n + (o.total || 0);                                   // cash / e-transfer / other: the full amount is take-home
  }, 0));
  return { fees, take_home, fee_pending: pending };
}

export function dashboard(snap, week) {
  const all = ordersForWeek(snap, week), live = all.filter(isLive), active = all.filter(isActive);
  const byStage = {}; all.forEach(o => { byStage[o.stage] = (byStage[o.stage] || 0) + 1; });
  const regular = active.filter(o => !o.custom), custom = all.filter(o => o.custom && isLive(o));
  const isCurrent = week === snap.current_week, ord = snap.ordering || {};
  const quota = Number((snap.settings || {}).WEEKLY_QUOTA_DOZENS ?? ord.quota_dozens ?? 10) || 0;
  const used = isCurrent && ord.in_window ? (ord.used_dozens || 0) : round2(regular.reduce((n, o) => n + (o.dozens || 0), 0));
  const sum = list => round2(list.reduce((n, o) => n + (o.total || 0), 0));
  const w = weekDays(snap, week);
  return {
    week, days: w, isCurrent, counts: byStage, total: all.length, live: live.length,
    dozens: { used, quota, left: quota ? Math.max(0, round2(quota - used)) : null, custom: round2(custom.reduce((n, o) => n + (o.dozens || 0), 0)), all: round2(live.reduce((n, o) => n + (o.dozens || 0), 0)) },
    revenue: Object.assign({ ordered: sum(live), confirmed: sum(active), paid: sum(active.filter(o => o.paid)), unpriced: live.filter(o => o.total == null).length }, squareFeeTotals_(active.filter(o => o.paid))),
    alerts: {
      // Custom requests can be for any upcoming week, so the review queue looks at every week from today on.
      review: (snap.orders || []).filter(o => isReview(o) && (!o.needed_by || o.needed_by >= (snap.today || ''))).sort((a, b) => String(a.received_at).localeCompare(String(b.received_at))),
      unpaid: active.filter(o => !o.paid && !DONE.includes(o.stage)).concat(active.filter(o => !o.paid && DONE.includes(o.stage))),
      allergy: live.filter(o => o.allergy),
      notes: live.filter(o => o.notes)
    },
    ordering: isCurrent ? ord : null
  };
}

export function bakeList(snap, week, { includeReview = false } = {}) {
  const orders = ordersForWeek(snap, week).filter(o => isActive(o) || (includeReview && isReview(o)));
  const map = new Map();
  orders.forEach(o => (o.items || []).forEach(i => {
    const key = i.product_id || i.name;
    if (!map.has(key)) map.set(key, { product_id: i.product_id, name: i.name.replace(/ cookies$/i, ''), dozens: 0, cookies: 0, other: 0, orders: [], allergy: false });
    const p = map.get(key), cookies = i.cookies || (i.dozens ? Math.round(i.dozens * 12) : 0);
    p.dozens = round2(p.dozens + (i.dozens || 0)); p.cookies += cookies; if (!cookies) p.other += i.quantity || 0;
    p.orders.push({ id: o.id, customer: o.customer, line: itemLine(i), cookies, dozens: i.dozens || 0, allergy: o.allergy, review: isReview(o), stage: o.stage });
    if (o.allergy) p.allergy = true;
  }));
  const list = [...map.values()].sort((a, b) => b.cookies - a.cookies || a.name.localeCompare(b.name));
  return { products: list, orders: orders.length, dozens: round2(list.reduce((n, p) => n + p.dozens, 0)), cookies: list.reduce((n, p) => n + p.cookies, 0), allergyOrders: orders.filter(o => o.allergy) };
}

export function runSheet(snap, week) {
  const orders = ordersForWeek(snap, week).filter(isActive), spots = snap.pickup_spots || [];
  const groups = spots.map(s => ({ kind: 'pickup', id: s.id, title: s.label, times: s.times, orders: [] }));
  const other = { kind: 'pickup', id: '', title: 'Pickup, spot not set', times: '', orders: [] };
  const deliveries = new Map();
  orders.forEach(o => {
    if (o.method === 'delivery') {
      const key = o.delivery_area || o.pickup_location || 'other';
      if (!deliveries.has(key)) deliveries.set(key, { kind: 'delivery', id: key, title: 'Delivery: ' + (o.pickup_location || key), times: '', orders: [] });
      deliveries.get(key).orders.push(o);
    } else (groups.find(g => g.id === o.pickup_id) || other).orders.push(o);
  });
  const all = groups.concat(other.orders.length ? [other] : [], [...deliveries.values()]);
  all.forEach(g => g.orders.sort((a, b) => a.customer.localeCompare(b.customer)));
  return { pickupDay: weekDays(snap, week).pickup, groups: all.filter(g => g.orders.length || g.kind === 'pickup' && g.id), count: orders.length };
}

export function customers(snap) {
  const map = new Map();
  (snap.orders || []).forEach(o => {
    const key = (o.email || '').toLowerCase() || String(o.phone || '').replace(/\D/g, '') || o.customer.toLowerCase();
    if (!map.has(key)) map.set(key, { key, name: o.customer, email: o.email, phone: o.phone, orders: [], spent: 0, dozens: 0, last: '' });
    const c = map.get(key); c.orders.push(o);
    if (!c.phone && o.phone) c.phone = o.phone; if (!c.email && o.email) c.email = o.email;
    if (isActive(o)) { c.spent = round2(c.spent + (o.total || 0)); c.dozens = round2(c.dozens + (o.dozens || 0)); }
    if ((o.needed_by || '') > c.last) { c.last = o.needed_by || ''; c.name = o.customer || c.name; }
  });
  return [...map.values()].map(c => (c.orders.sort((a, b) => String(b.needed_by).localeCompare(String(a.needed_by))), c)).sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
}

export function sales(snap) {
  const map = new Map();
  (snap.orders || []).forEach(o => {
    if (!o.week) return;
    if (!map.has(o.week)) map.set(o.week, { week: o.week, orders: 0, dozens: 0, ordered: 0, confirmed: 0, paid: 0, declined: 0, fees: 0, take_home: 0, fee_pending: 0, _paid: [] });
    const w = map.get(o.week);
    if (!isLive(o)) { w.declined++; return; }
    w.orders++; w.dozens = round2(w.dozens + (o.dozens || 0)); w.ordered = round2(w.ordered + (o.total || 0));
    if (isActive(o)) w.confirmed = round2(w.confirmed + (o.total || 0));
    if (isActive(o) && o.paid) { w.paid = round2(w.paid + (o.total || 0)); w._paid.push(o); }
  });
  const weeks = [...map.values()].sort((a, b) => b.week.localeCompare(a.week));
  weeks.forEach(w => { const f = squareFeeTotals_(w._paid); w.fees = f.fees; w.take_home = f.take_home; w.fee_pending = f.fee_pending; delete w._paid; });
  const tot = weeks.reduce((t, w) => ({ orders: t.orders + w.orders, dozens: round2(t.dozens + w.dozens), confirmed: round2(t.confirmed + w.confirmed), paid: round2(t.paid + w.paid), fees: round2(t.fees + w.fees), take_home: round2(t.take_home + w.take_home), fee_pending: t.fee_pending + w.fee_pending }), { orders: 0, dozens: 0, confirmed: 0, paid: 0, fees: 0, take_home: 0, fee_pending: 0 });
  return { weeks, totals: tot, max: Math.max(1, ...weeks.map(w => w.confirmed)) };
}

export function weekChecklist(snap, week) {
  const tpl = (snap.checklists && snap.checklists.template && snap.checklists.template.week) || [];
  const ticks = (((snap.checklists || {}).ticks || {})[week] || {}).week || {};
  const bake = bakeList(snap, week).products.filter(p => p.cookies > 0);
  const items = [];
  tpl.forEach(t => {
    if (t.id === 'bake-each' && bake.length) {
      bake.forEach(p => items.push({ id: 'bake:' + p.product_id, label: `Bake ${p.name} (${dz(p.dozens)} dozen, ${p.cookies} cookies)`, sub: true, done: !!(ticks['bake:' + p.product_id] || {}).done }));
    } else items.push({ id: t.id, label: t.label, done: !!(ticks[t.id] || {}).done, at: (ticks[t.id] || {}).at });
  });
  return { items, done: items.filter(i => i.done).length, total: items.length };
}
export function orderChecklist(snap, o) {
  const tpl = (snap.checklists && snap.checklists.template && snap.checklists.template.order) || [];
  const ticks = (((snap.checklists || {}).ticks || {})[o.week] || {})[o.id] || {};
  const items = tpl.map(t => ({ id: t.id, label: t.label, done: !!(ticks[t.id] || {}).done }));
  return { items, done: items.filter(i => i.done).length, total: items.length };
}

export function filterOrders(snap, { week = 'all', q = '', status = 'all', method = 'all', spot = 'all' } = {}) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (snap.orders || []).filter(o => {
    if (week !== 'all' && o.week !== week) return false;
    if (status === 'review' && !isReview(o)) return false;
    if (status === 'open' && !(isActive(o) && !DONE.includes(o.stage))) return false;
    if (status === 'unpaid' && !(isActive(o) && !o.paid)) return false;
    if (status === 'done' && !DONE.includes(o.stage)) return false;
    if (status === 'closed' && isLive(o)) return false;
    if (!['all', 'review', 'open', 'unpaid', 'done', 'closed'].includes(status) && o.stage !== status) return false;
    if (method !== 'all' && o.method !== method) return false;
    if (spot !== 'all' && (o.method === 'delivery' ? (o.delivery_area || 'other') !== spot : o.pickup_id !== spot)) return false;
    if (words.length) { const hay = [o.id, o.customer, o.email, o.phone, o.notes, o.allergy, itemsText(o)].join(' ').toLowerCase(); if (!words.every(w => hay.includes(w))) return false; }
    return true;
  }).sort((a, b) => (isReview(b) - isReview(a)) || String(b.needed_by).localeCompare(String(a.needed_by)) || String(b.received_at).localeCompare(String(a.received_at)));
}

/* Optimistic update of the saved snapshot while a change waits to be sent (offline). The server answer replaces it. */
export function applyLocal(snap, op, a) {
  const s = JSON.parse(JSON.stringify(snap)), o = (s.orders || []).find(x => x.id === a.order_id);
  if (op === 'setStage' && o) { o.stage = a.stage; if (a.stage === 'Paid') o.paid = true; if (a.stage === 'Cancelled' || a.stage === 'Declined') o.paid = o.paid; o._pending = true; }
  if (op === 'markPaid' && o) { o.paid = a.paid !== false; o.payment_method = o.paid ? (a.payment_method || 'Square') : ''; if (!o.paid && o.stage === 'Paid') o.stage = o.custom ? 'Approved' : 'Confirmed'; if (o.paid && (o.stage === 'Confirmed' || o.stage === 'Approved')) o.stage = 'Paid'; o._pending = true; }
  if (op === 'updateOrder' && o) { ['private_notes', 'note_to_customer', 'phone', 'allergy'].forEach(k => { if (k in a) o[k] = a[k]; }); o._pending = true; }
  if (op === 'check') { const t = (s.checklists = s.checklists || {}).ticks = s.checklists.ticks || {}; ((t[a.week] = t[a.week] || {})[a.scope] = t[a.week][a.scope] || {})[a.item_id] = { done: !!a.done, at: null }; }
  return s;
}
