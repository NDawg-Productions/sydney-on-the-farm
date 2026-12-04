/* Batches: scale each recipe to the cookies on the bake list. Pure functions (no DOM), so they run offline and in Node tests.
 * Nothing is guessed: an ingredient with no amount stays "as needed", and a cookie with no recipe asks for one. */
const FR = [[0, ''], [0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'], [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞']];
const UFR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8, '⅙': 1 / 6, '⅚': 5 / 6 };
export const UNITS = [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['L', 'L'], ['cup', 'cup'], ['tbsp', 'tbsp'], ['tsp', 'tsp'], ['each', 'each / eggs'], ['oz', 'oz'], ['lb', 'lb'], ['pinch', 'pinch'], ['', '(none)']];
const r = (n, d = 0) => { const f = 10 ** d; return Math.round(n * f) / f; };
const num = n => r(n, 2).toLocaleString('en-CA', { maximumFractionDigits: 2 });

/* "1 1/2", "1½", "½", "0.75", "1,5" -> number; '' -> null; anything else -> NaN */
export function parseAmount(s) {
  const t = String(s == null ? '' : s).trim().replace(/⁄/g, '/');
  if (!t) return null;
  let m;
  if ((m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t))) return +m[3] ? +m[1] + m[2] / m[3] : NaN;
  if ((m = /^(\d+)\s*([¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])$/.exec(t))) return +m[1] + UFR[m[2]];
  if ((m = /^([¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])$/.exec(t))) return UFR[m[1]];
  if ((m = /^(\d+)\/(\d+)$/.exec(t))) return +m[2] ? m[1] / m[2] : NaN;
  if ((m = /^\d+(?:[.,]\d+)?$/.exec(t))) return Number(t.replace(',', '.'));
  return NaN;
}
/* 1.375 -> "1⅜"; to the nearest step (1/8 or 1/4) */
export function fraction(n, step = 0.125) {
  const q = Math.round(n / step) * step, whole = Math.floor(q + 1e-9), fr = r(q - whole, 3);
  const glyph = (FR.find(f => Math.abs(f[0] - fr) < 1e-6) || [0, ''])[1];
  return whole ? (glyph ? whole + ' ' + glyph : String(whole)) : (glyph || '0');
}
export function amountText(a) { return a == null ? '' : (Math.abs(a - Math.round(a)) < 1e-9 ? String(Math.round(a)) : fraction(a, a < 1 ? 0.125 : 0.125).replace(/^0$/, String(r(a, 3)))); }
const isEgg = name => /\beggs?\b|\byolks?\b|\bwhites?\b/i.test(name || '');
const plural = (u, n) => (u === 'cup' && n > 1 ? 'cups' : u);

/* One scaled amount, shown the way a baker measures it. Returns { text, note } */
export function show(amount, unit, name) {
  if (amount == null) return { text: 'as needed', note: '' };
  const u = unit || '';
  if (u === 'g' || u === 'ml') {
    const big = u === 'g' ? 'kg' : 'L', t = amount < 10 ? r(amount, 1) : Math.round(amount);
    return { text: t.toLocaleString('en-CA') + ' ' + u, note: amount >= 1000 ? '= ' + num(amount / 1000) + ' ' + big : '' };
  }
  if (u === 'kg' || u === 'L') return { text: num(amount) + ' ' + u, note: '= ' + Math.round(amount * 1000).toLocaleString('en-CA') + ' ' + (u === 'kg' ? 'g' : 'ml') };
  if (u === 'cup') {
    if (amount < 0.125 - 1e-9) return show(amount * 16, 'tbsp', name);
    return { text: fraction(amount, 0.125) + ' ' + plural('cup', amount), note: '' };
  }
  if (u === 'tbsp') return { text: fraction(amount, 0.25) + ' tbsp', note: amount >= 4 ? '= ' + fraction(amount / 16, 0.125) + ' cup' : '' };
  if (u === 'tsp') return { text: fraction(amount, amount < 1 ? 0.125 : 0.25) + ' tsp', note: amount >= 3 ? '= ' + fraction(amount / 3, 0.25) + ' tbsp' : '' };
  if (u === 'each') {
    const whole = Math.floor(amount + 0.05), part = r(amount - whole, 2);
    if (isEgg(name)) {
      if (part < 0.05) return { text: whole + (whole === 1 ? ' egg' : ' eggs'), note: '' };
      if (part > 0.9) return { text: (whole + 1) + ' eggs', note: 'Exact ' + r(amount, 2) + ' eggs, rounded up.' };
      return { text: (whole ? whole + (whole === 1 ? ' egg' : ' eggs') + ' + ' : '') + Math.round(part * 50) + ' g beaten egg', note: 'Exact ' + r(amount, 2) + ' eggs. Beat 1 more egg and weigh ' + Math.round(part * 50) + ' g of it (a large egg is about 50 g without the shell).' };
    }
    return { text: part < 0.05 ? String(whole) : String(r(amount, 1)), note: part >= 0.05 ? 'Exact ' + r(amount, 2) : '' };
  }
  if (u === 'oz') return { text: r(amount, 1) + ' oz', note: amount >= 16 ? '= ' + r(amount / 16, 2) + ' lb' : '' };
  if (u === 'lb') return { text: r(amount, 2) + ' lb', note: '' };
  return { text: r(amount, 1) + (u ? ' ' + u : ''), note: '' };
}
export function yieldCookies(rec) { const q = Number(rec && rec.yield_qty); if (!(q > 0)) return null; return rec.yield_unit === 'dozen' ? q * 12 : q; }

/* Scale one recipe to `cookies` cookies. */
export function scaleRecipe(rec, cookies, { roundWhole = false } = {}) {
  const base = yieldCookies(rec); if (!base) return { error: 'no-yield' };
  const exact = cookies / base, batches = roundWhole ? Math.max(1, Math.ceil(exact - 1e-9)) : exact, factor = roundWhole ? batches : exact;
  const lines = (rec.ingredients || []).map(i => {
    const scaled = i.amount == null ? null : i.amount * factor, s = show(scaled, i.unit, i.name);
    return { name: i.name, unit: i.unit, note: i.note || '', base: i.amount, scaled, text: s.text, hint: s.note };
  });
  return { factor: r(factor, 3), exact: r(exact, 3), batches: roundWhole ? batches : null, makes: Math.round(base * factor), spare: Math.max(0, Math.round(base * factor - cookies)), base, lines, missing: lines.filter(l => l.base == null).length };
}

/* The whole week. bake = O.bakeList(...) result; recipes = snap.recipes. */
export function batchPlan(bake, recipes, { extraPct = 0, roundWhole = false } = {}) {
  const byProduct = new Map((recipes || []).filter(x => x.product_id).map(x => [x.product_id, x]));
  const cards = (bake.products || []).filter(p => p.cookies > 0).map(p => {
    const needed = Math.ceil(p.cookies * (1 + (Number(extraPct) || 0) / 100) - 1e-9), rec = byProduct.get(p.product_id) || null;
    return { product_id: p.product_id, name: p.name, ordered: p.cookies, needed, recipe: rec, scaled: rec ? scaleRecipe(rec, needed, { roundWhole }) : null };
  });
  const others = (bake.products || []).filter(p => !(p.cookies > 0)).map(p => ({ product_id: p.product_id, name: p.name, qty: p.other }));
  return { cards, others, missing: cards.filter(c => !c.recipe || (c.scaled && c.scaled.error)).length, shopping: shoppingList(cards) };
}

/* Combined shopping list: same ingredient + same kind of unit are added up (g with kg, ml with L, cups with tbsp and tsp). */
const FAM = { g: ['mass', 1], kg: ['mass', 1000], ml: ['vol', 1], L: ['vol', 1000], cup: ['us', 48], tbsp: ['us', 3], tsp: ['us', 1], oz: ['oz', 1], lb: ['oz', 16], each: ['each', 1] };
export function ingredientKey(name) {
  return String(name || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(',')[0].replace(/\b(large|medium|small|softened|melted|room temperature|cold|packed|sifted|unsalted|salted)\b/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/\s+/g, ' ').split(' ').map(w => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).join(' ');
}
export function shoppingList(cards) {
  const m = new Map();
  cards.forEach(c => { if (!c.scaled || c.scaled.error) return; c.scaled.lines.forEach(l => {
    const fam = FAM[l.unit] || [l.unit || 'other', 1], key = ingredientKey(l.name) + '|' + fam[0];
    if (!m.has(key)) m.set(key, { name: l.name, fam: fam[0], unit: l.unit, total: 0, asNeeded: false, from: new Set() });
    const e = m.get(key); e.from.add(c.name);
    if (l.scaled == null) e.asNeeded = true; else e.total += l.scaled * fam[1];
  }); });
  return [...m.values()].map(e => {
    let text;
    if (!e.total) text = 'as needed';
    else if (e.fam === 'mass') text = show(e.total, 'g', e.name).text + (e.total >= 1000 ? ' (' + num(e.total / 1000) + ' kg)' : '');
    else if (e.fam === 'vol') text = show(e.total, 'ml', e.name).text + (e.total >= 1000 ? ' (' + num(e.total / 1000) + ' L)' : '');
    else if (e.fam === 'us') text = e.total >= 12 ? show(e.total / 48, 'cup').text : e.total >= 3 ? show(e.total / 3, 'tbsp').text : show(e.total, 'tsp').text;
    else if (e.fam === 'oz') text = show(e.total, 'oz').text;
    else if (e.fam === 'each') { const n = Math.ceil(e.total - 0.05); text = isEgg(e.name) ? n + (n === 1 ? ' egg' : ' eggs') + (Math.abs(n - e.total) > 0.05 ? ' (' + r(e.total, 2) + ' exact, rounded up)' : '') : String(r(e.total, 1)); }
    else text = r(e.total, 1) + ' ' + e.unit;
    if (e.total && e.asNeeded) text += ' + some as needed';
    return { name: e.name, text, from: [...e.from] };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
