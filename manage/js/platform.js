/* On the Farm Management 1.1: Weeks, Products (with photos), Specials, Recipes (with file upload) and Batches. */
import * as B from './batches.js';
let C = null;                        // shared helpers from app.js: S, api, O, icon, header, weekBar, run, toast, openSheet, closeSheet, render, go, wide
export function init(ctx) { C = ctx; }
const esc = s => C.O.esc(s), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ic = (n, c) => C.icon(n, c);
const money = n => n == null ? '' : '$' + Number(n).toFixed(2);
const AV = [['available', 'Available'], ['seasonal', 'Seasonal'], ['limited', 'Limited time (special)'], ['coming-soon', 'Coming soon'], ['hidden', 'Hidden']];
const AVL = Object.fromEntries(AV.map(([v, t]) => [v, t.replace(' (special)', '')]));
const day = ymd => C.O.fmtDay(ymd);
const products = () => (C.S.snap.products || []);
const recipes = () => (C.S.snap.recipes || []);
const prod = id => products().find(p => p.id === id);
const recipeFor = pid => recipes().find(r => r.product_id === pid);
const photoSrc = ph => !ph ? '' : ph.thumb_url || (ph.bundled ? '../app/img/' + String(ph.file).replace(/\.(jpe?g|png|webp)$/i, '') + '-sm.webp' : '');
const isCookie = p => p && (p.dozens === 1 || p.cookie);

/* ================= Weeks ================= */
export function vWeeks() {
  const s = C.S.snap, st = s.settings || {}, weeks = s.weeks || [], n = Number(st.ADVANCE_WEEKS) || 1;
  const label = { open: ['Open', 'ok'], paused: ['Paused', 'warn'], full: ['Full', 'warn'], not_open: ['Not open yet', ''] };
  return C.header('Weeks', 'Customers can book ' + (n === 1 ? 'this week only' : 'up to ' + n + ' weeks ahead')) + `
  <section class="card"><form data-pform="advance" class="row2 inline-form">
    <label class="field"><span>Weeks customers can book ahead</span><select name="ADVANCE_WEEKS">${[1, 2, 3, 4, 5, 6, 8].map(k => `<option value="${k}" ${k === n ? 'selected' : ''}>${k === 1 ? '1 (this week only)' : k + ' weeks'}</option>`).join('')}</select></label>
    <div class="field"><span>Normal stock per week</span><b class="bigish">${C.O.dz(Number(st.WEEKLY_QUOTA_DOZENS) || 0)} dozen</b><a href="#/menu" class="small">Change in Settings</a></div>
    <button class="btn" type="submit">Save</button></form>
    <p class="small muted">Each week closes at the end of ${esc(st.ORDER_CLOSE_DAY || 'Tuesday')}. Custom orders (over ${C.O.dz(Number(st.CUSTOM_ORDER_THRESHOLD_DOZENS) || 3)} dozen) still need ${esc(st.CUSTOM_ORDER_MIN_LEAD_DAYS || 14)} days’ notice and do not use the week’s stock.</p></section>
  <ul class="weeks">${weeks.map(w => {
    const [t, cls] = w.current ? ['This week · ' + label[w.status][0], label[w.status][1]] : label[w.status] || [w.status, ''];
    const pct = w.stock_dozens ? Math.min(100, Math.round(w.used_dozens / w.stock_dozens * 100)) : 0;
    return `<li class="card weekcard ${w.status}" data-week-card="${esc(w.week_start)}"><form data-pform="week" data-week="${esc(w.week_start)}" class="stack">
      <header class="wk-h"><div><h2>${esc(C.O.fmtDay(w.pickup_date, true))}</h2><small class="muted">Orders ${w.status === 'not_open' ? 'open ' + esc(new Date(w.opens_at).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: s.timezone })) : 'close ' + esc(new Date(w.closes_at).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: s.timezone }))}</small></div><span class="stage ${cls === 'ok' ? 'st-confirmed' : cls === 'warn' ? 'st-needs-review' : ''}">${esc(t)}</span></header>
      <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${w.stock_dozens}" aria-valuenow="${w.used_dozens}" aria-label="Dozens booked"><span data-w="${pct}"></span></div>
      <p class="small"><b>${C.O.dz(w.used_dozens)}</b> of ${w.stock_dozens ? C.O.dz(w.stock_dozens) : '∞'} dozen booked${w.stock_override ? ' <span class="flag">custom stock</span>' : ''}</p>
      <div class="row2"><label class="field"><span>Stock this week (dozen)</span><input name="stock" type="number" inputmode="decimal" min="0" max="500" step="0.5" value="${w.stock_override ? esc(w.stock_dozens) : ''}" placeholder="${esc(st.WEEKLY_QUOTA_DOZENS)} (normal)"></label>
      <label class="toggle big"><input type="checkbox" name="paused" ${w.paused ? 'checked' : ''}><span></span> Pause this week (away)</label></div>
      <label class="field"><span>Note to customers when paused (optional)</span><input name="note" maxlength="200" value="${esc(w.note)}" placeholder="Away this week, back on the 18th"></label>
      <button class="btn" type="submit">Save week</button></form></li>`;
  }).join('')}</ul>`;
}

/* ================= Products ================= */
export function vProducts() {
  const arg = C.S.arg;
  if (arg === 'new' || arg === 'new-special' || arg === 'new-item' || (arg && prod(arg))) return productEditor(arg);
  const showArch = C.S.showArchived, list = products().filter(p => showArch || !p.archived).sort((a, b) => a.sort - b.sort);
  return C.header('Products', list.length + ' on the menu') + `
  <div class="actionsbar"><a class="btn primary" href="#/products/new">${ic('plus')} New cookie</a><a class="btn" href="#/products/new-special">${ic('plus')} New special</a><a class="btn" href="#/products/new-item">${ic('plus')} Other item</a>
    <label class="toggle"><input type="checkbox" data-pchange="arch" ${showArch ? 'checked' : ''}><span></span> Show archived</label></div>
  <ul class="plist">${list.map((p, i) => `<li class="prow ${p.archived ? 'archived' : ''}">
    <a class="row" href="#/products/${esc(p.id)}">${photoSrc(p.photo) ? `<img class="thumb" src="${esc(photoSrc(p.photo))}" alt="" loading="lazy" referrerpolicy="no-referrer" width="64" height="64">` : `<span class="thumb none" aria-hidden="true">${ic('bake')}</span>`}
      <span><b>${esc(p.name)}</b><small>${esc(priceLine(p))}</small><small>${chips(p)}</small></span></a>
    <div class="reorder"><button class="iconbtn" data-pact="up" data-id="${esc(p.id)}" aria-label="Move ${esc(p.name)} up" ${i ? '' : 'disabled'}>↑</button><button class="iconbtn" data-pact="down" data-id="${esc(p.id)}" aria-label="Move ${esc(p.name)} down" ${i < list.length - 1 ? '' : 'disabled'}>↓</button></div></li>`).join('')}</ul>`;
}
function priceLine(p) {
  const o = (p.options || []).filter(x => x.price != null);
  if (o.length) return o.map(x => x.label.replace(/\s*\(.*\)/, '') + ' ' + money(x.price)).join(' · ');
  return p.price != null ? money(p.price) + (p.unit ? ' ' + p.unit : '') : 'No price yet (customers see “Pricing coming soon”)';
}
function chips(p) {
  const out = [`<span class="stage ${p.orderable ? 'st-confirmed' : ''}">${esc(p.archived ? 'Archived' : AVL[p.availability_raw || p.availability] || p.availability)}</span>`];
  if (p.special && (p.available_from || p.available_until)) out.push(`<span class="flag">${esc((p.available_from ? day(p.available_from) : '…') + ' to ' + (p.available_until ? day(p.available_until) : '…'))}</span>`);
  if (p.badge) out.push(`<span class="flag custom">${esc(p.badge)}</span>`);
  if (!p.priced && p.availability_raw !== 'hidden' && p.availability_raw !== 'coming-soon') out.push('<span class="flag unpaid">No price</span>');
  if (recipeFor(p.id)) out.push('<span class="flag">Recipe</span>');
  return out.join(' ');
}
const sizeRow = o => `<div class="sizerow" data-size><input type="hidden" name="s_id" value="${esc(o.id || '')}"><label class="field"><span>Size</span><input name="s_label" maxlength="80" value="${esc(o.label || '')}" placeholder="Half dozen (6 cookies)"></label>
  <label class="field price"><span>Price $</span><input name="s_price" inputmode="decimal" value="${o.price == null ? '' : Number(o.price).toFixed(2)}" placeholder="No price yet"></label>
  <label class="field small-field"><span>Counts as (dozen)</span><input name="s_dozens" inputmode="decimal" value="${o.dozens == null ? '' : esc(o.dozens)}" placeholder="0.5"></label>
  <button type="button" class="iconbtn" data-pact="del-size" aria-label="Remove size">${C.icon('x')}</button></div>`;
function productEditor(arg) {
  const isNew = arg.startsWith('new'), kind = arg === 'new-item' ? 'item' : 'cookie', special = arg === 'new-special';
  const p = isNew ? { id: '', name: '', category: (C.S.snap.categories || [])[0] ? C.S.snap.categories[0].id : 'cookies', availability_raw: special ? 'limited' : 'hidden', description: '', options: kind === 'cookie' ? [{ id: 'half-dozen', label: 'Half dozen (6 cookies)', price: null, dozens: 0.5 }, { id: 'dozen', label: '1 dozen (12 cookies)', price: null, dozens: 1 }] : [], dozens: kind === 'cookie' ? 1 : null, photos: [], badge: special ? 'Limited' : '' } : prod(arg);
  const av = p.availability_raw || p.availability, rec = !isNew && recipeFor(p.id), cats = C.S.snap.categories || [];
  const pics = [p.photo].concat(p.photos || []).filter(Boolean);
  const title = isNew ? (special ? 'New special' : kind === 'item' ? 'New item' : 'New cookie') : p.name;
  return C.header(esc(title), isNew ? 'Fill in what you know. Leave a price blank until you decide it.' : '', { back: '#/products' }) + `
  <form data-pform="product" data-id="${esc(p.id)}" data-kind="${kind}" class="stack editor">
    <section class="card stack"><h2>Basics</h2>
      <label class="field"><span>Name</span><input name="name" maxlength="120" required value="${esc(p.name)}" placeholder="Gingerbread Cookies"></label>
      <div class="row2"><label class="field"><span>Category</span><select name="category">${cats.map(c => `<option value="${esc(c.id)}" ${c.id === p.category ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
      <label class="field"><span>Shows as</span><select name="availability">${AV.map(([v, t]) => `<option value="${v}" ${av === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <label class="field"><span>Description</span><textarea name="description" maxlength="600" rows="3">${esc(p.description || '')}</textarea></label>
      <div class="row2"><label class="field"><span>Badge (optional)</span><input name="badge" maxlength="30" value="${esc(p.badge || '')}" placeholder="New, Limited, Holiday"></label>
      <label class="toggle"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}><span></span> Show under “What’s baking this week”</label></div>
      ${av === 'seasonal' ? `<label class="toggle"><input type="checkbox" name="in_season" ${p.in_season ? 'checked' : ''}><span></span> In season now (customers can order it)</label>` : ''}
    </section>
    <section class="card stack"><h2>Sizes and prices</h2><p class="small muted">Prices are only what you type. Blank = “Pricing coming soon” and it can’t be ordered.</p>
      <div id="sizes">${(p.options || []).map(sizeRow).join('')}</div><button type="button" class="linkbtn" data-pact="add-size">+ Add a size</button>
      ${kind === 'item' || !(p.options || []).length ? `<div class="row2"><label class="field price"><span>Single price $ (no sizes)</span><input name="price" inputmode="decimal" value="${p.price == null ? '' : Number(p.price).toFixed(2)}" placeholder="No price yet"></label><label class="field"><span>Unit</span><input name="unit" maxlength="80" value="${esc(p.unit || '')}" placeholder="per jar"></label></div>` : ''}
      <label class="field small-field"><span>Counts toward the weekly dozens (per 1)</span><input name="dozens" inputmode="decimal" value="${p.dozens == null ? '' : esc(p.dozens)}" placeholder="blank = does not count"></label>
    </section>
    <section class="card stack special-box ${av === 'limited' || p.available_from || p.available_until ? 'on' : ''}"><h2>Limited-time special</h2><p class="small muted">Pick the first and last pickup dates it can be ordered for. Before that it shows as “Coming soon”; after, it disappears.</p>
      <div class="row2"><label class="field"><span>Available from (pickup date)</span><input type="date" name="available_from" value="${esc(p.available_from || '')}"></label>
      <label class="field"><span>Available until (pickup date)</span><input type="date" name="available_until" value="${esc(p.available_until || '')}"></label></div>
      <label class="field small-field"><span>Most per week (dozen, optional)</span><input name="week_cap_dozens" inputmode="decimal" value="${p.week_cap_dozens == null ? '' : esc(p.week_cap_dozens)}" placeholder="no limit"></label></section>
    <section class="card stack"><h2>Allergens and ingredients</h2>
      <label class="field"><span>Allergens (comma-separated)</span><input name="allergens" maxlength="300" value="${esc(p.allergens_text || '')}" placeholder="wheat, milk, egg, soy"></label>
      <label class="field"><span>Ingredients shown to customers (optional)</span><textarea name="ingredients" rows="2" maxlength="800">${esc(p.ingredients || '')}</textarea></label>
      <label class="field"><span>Note on the menu card (optional)</span><input name="note" maxlength="300" value="${esc(p.note || '')}"></label></section>
    <section class="card stack"><h2>Photos</h2>
      ${isNew ? '<p class="small muted">Save the product first, then add photos.</p>' : `<ul class="photos">${pics.map((ph, i) => `<li class="${i === 0 ? 'is-main' : ''}">${photoSrc(ph) ? `<img src="${esc(photoSrc(ph))}" alt="" referrerpolicy="no-referrer" width="160" height="120">` : `<span class="thumb none">${esc(ph.file)}</span>`}
        ${i === 0 ? '<span class="flag custom">Main photo</span>' : `<button type="button" class="btn small-btn" data-pact="main-photo" data-file="${esc(ph.file)}">Make main</button>`}
        <button type="button" class="iconbtn" data-pact="remove-photo" data-file="${esc(ph.file)}" aria-label="Remove this photo">${C.icon('x')}</button></li>`).join('')}</ul>
      <label class="btn filebtn">${ic('plus')} Add photos<input type="file" accept="image/*" multiple data-pfile="photo" data-id="${esc(p.id)}" class="sr"></label>
      <label class="field"><span>Photo description (for people who can’t see it)</span><input name="photo_alt" maxlength="200" value="${esc(p.photo_alt || '')}"></label>`}</section>
    <section class="card stack"><h2>Recipe</h2>
      ${isNew ? '<p class="small muted">After saving you can add or upload the recipe for the batch calculator.</p>' : rec ? `<a class="row" href="#/recipes/${esc(rec.id)}"><span><b>${esc(rec.name)}</b><small>Makes ${esc(rec.yield_qty)} ${esc(rec.yield_unit)} · ${rec.ingredients.length} ingredients</small></span>${ic('next')}</a>` :
      `<p class="small">No recipe yet. Add it so Batches can work out the exact amounts.</p><div class="actionsbar"><a class="btn" href="#/recipes/new-for/${esc(p.id)}">Type the recipe</a><label class="btn filebtn">Upload recipe file<input type="file" accept="image/*,.pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-pfile="recipe" data-id="${esc(p.id)}" class="sr"></label></div>`}</section>
    <div class="savebar"><button class="btn primary big" type="submit">${isNew ? 'Save new product' : 'Save changes'}</button>
      ${isNew ? '' : p.archived ? `<button type="button" class="btn" data-pact="archive" data-id="${esc(p.id)}" data-on="0">Restore</button>` : `<button type="button" class="btn danger" data-pact="archive" data-id="${esc(p.id)}" data-on="1">Archive</button>`}</div>
  </form>`;
}
function readProductForm(f) {
  const v = n => (f.elements[n] ? f.elements[n].value.trim() : undefined);
  const out = { name: v('name'), category: v('category'), availability: v('availability'), description: v('description'), badge: v('badge'), allergens: v('allergens'), ingredients: v('ingredients'), note: v('note'),
    available_from: v('available_from'), available_until: v('available_until'), week_cap_dozens: v('week_cap_dozens'), dozens: v('dozens'), featured: f.elements.featured.checked };
  if (f.elements.in_season) out.in_season = f.elements.in_season.checked;
  if (f.elements.price) { out.price = v('price'); out.unit = v('unit'); }
  if (f.elements.photo_alt) out.photo_alt = v('photo_alt');
  out.options = [...f.querySelectorAll('[data-size]')].map(r => ({ id: r.querySelector('[name=s_id]').value, label: r.querySelector('[name=s_label]').value.trim(), price: r.querySelector('[name=s_price]').value.trim().replace(/^\$/, ''), dozens: r.querySelector('[name=s_dozens]').value.trim() })).filter(o => o.label);
  if (f.dataset.kind === 'cookie' && !f.dataset.id) { out.kind = 'cookie'; }
  if (out.options.length && out.dozens === '1' && !f.dataset.id) { out.min_qty = 0.5; out.qty_step = 0.5; }
  Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
  return out;
}

/* ---- photo crop + upload ---- */
async function fileToImage(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('That picture could not be opened. Try a JPG or PNG.'); }
  return { img, url };
}
function toB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); }); }
const canvasBlob = (cv, q) => new Promise(res => cv.toBlob(b => res(b), 'image/jpeg', q));
/* Resize to at most `max` px on the long side and return JPEG base64 under `limit` bytes (quality steps down if needed). */
export async function compressImage(img, crop, max = 1600, limit = 1.4 * 1024 * 1024) {
  const sw = crop ? crop.w : img.naturalWidth, sh = crop ? crop.h : img.naturalHeight, k = Math.min(1, max / Math.max(sw, sh));
  const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, crop ? crop.x : 0, crop ? crop.y : 0, sw, sh, 0, 0, cv.width, cv.height);
  for (const q of [0.86, 0.78, 0.68, 0.55]) { const b = await canvasBlob(cv, q); if (b && b.size <= limit) return { b64: await toB64(b), size: b.size, w: cv.width, h: cv.height }; }
  throw new Error('That picture is too big even after shrinking it.');
}
function cropSheet(file, pid, queue) {
  fileToImage(file).then(({ img, url }) => {
    const st = { aspect: 4 / 3, zoom: 1, cx: 0.5, cy: 0.5 };
    C.openSheet('Crop photo', `<div class="cropbox"><canvas id="cropcv" width="640" height="480" aria-label="Photo preview. Drag to move."></canvas></div>
      <div class="chips" role="group" aria-label="Shape">${[['4:3', 4 / 3], ['Square', 1], ['Whole photo', 0]].map(([t, a], i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-aspect="${a}">${t}</button>`).join('')}</div>
      <label class="field"><span>Zoom</span><input type="range" id="cropzoom" min="1" max="3" step="0.01" value="1"></label>
      <label class="toggle"><input type="checkbox" name="set_main" ${prod(pid) && prod(pid).photo ? '' : 'checked'}><span></span> Make this the main photo</label>
      <p class="small muted">${esc(file.name || 'photo')} · it is made smaller before it is sent (about 1600 px, JPEG).</p>
      <button class="btn primary big" type="submit">Upload photo</button>`, async els => {
      const crop = cropRect(img, st);
      try {
        C.toast('Uploading…'); const c = await compressImage(img, crop);
        await C.run(() => C.api.call('uploadPhoto', { product_id: pid, data: c.b64, mime: 'image/jpeg', set_main: els.set_main.checked }), 'Photo added.');
      } catch (e) { C.toast(e.message, true); }
      URL.revokeObjectURL(url); if (queue.length) cropSheet(queue.shift(), pid, queue);
    });
    const cv = $('#cropcv'), draw = () => drawCrop(cv, img, st);
    draw();
    $('#cropzoom').addEventListener('input', e => { st.zoom = +e.target.value; draw(); });
    $$('[data-aspect]').forEach(b => b.addEventListener('click', () => { $$('[data-aspect]').forEach(x => x.classList.remove('on')); b.classList.add('on'); st.aspect = +b.dataset.aspect; draw(); }));
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; const r = cropRect(img, st), sc = cv.clientWidth / r.w; st.cx = drag.cx - (e.clientX - drag.x) / sc / img.naturalWidth; st.cy = drag.cy - (e.clientY - drag.y) / sc / img.naturalHeight; draw(); });
    cv.addEventListener('pointerup', () => { drag = null; });
  }).catch(e => C.toast(e.message, true));
}
export function cropRect(img, st) {
  const W = img.naturalWidth, H = img.naturalHeight, a = st.aspect || W / H;
  let w = W, h = W / a; if (h > H) { h = H; w = H * a; }
  w /= st.zoom; h /= st.zoom;
  const x = Math.max(0, Math.min(W - w, st.cx * W - w / 2)), y = Math.max(0, Math.min(H - h, st.cy * H - h / 2));
  st.cx = (x + w / 2) / W; st.cy = (y + h / 2) / H;
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
function drawCrop(cv, img, st) {
  const r = cropRect(img, st); cv.width = 640; cv.height = Math.round(640 * r.h / r.w);
  cv.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, cv.width, cv.height);
}

/* ================= Recipes ================= */
export function vRecipes() {
  const a = C.S.arg;
  if (a === 'review') return recipeReview();
  if (a === 'new' || a.startsWith('new-for/')) return recipeEditor(null, a.startsWith('new-for/') ? a.slice(8) : '');
  if (a) { const r = recipes().find(x => x.id === a); if (r) return recipeEditor(r); }
  const db = C.S.snap.recipe_db || {}, list = recipes();
  const cookies = products().filter(p => !p.archived && isCookie(p) && p.availability_raw !== 'hidden');
  const missing = cookies.filter(p => !recipeFor(p.id));
  return C.header('Recipes', list.length ? list.length + ' recipe' + (list.length > 1 ? 's' : '') : 'Add your recipes for the batch calculator') + `
  ${db.ready ? '' : `<div class="note warn">${ic('alert')} The Recipe Database isn’t set up yet. In the Sheet, run <b>Sydney on the Farm › Apply platform update</b> once.</div>`}
  <div class="actionsbar"><a class="btn primary" href="#/recipes/new">${ic('plus')} Type a recipe</a>
    <label class="btn filebtn">${ic('plus')} Upload recipe file<input type="file" accept="image/*,.pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-pfile="recipe" class="sr"></label>
    <button class="btn" data-pact="paste-recipe">Paste recipe text</button>${db.url ? `<a class="btn" href="${esc(db.url)}" target="_blank" rel="noopener">Open Recipe Database</a>` : ''}</div>
  ${list.length ? `<ul class="rows card">${list.map(r => { const p = r.product_id && prod(r.product_id); return `<li><a class="row" href="#/recipes/${esc(r.id)}"><span><b>${esc(r.name)}</b>
    <small>${r.yield_qty ? 'Makes ' + esc(r.yield_qty) + ' ' + esc(r.yield_unit) : '<span class="warn-text">No yield yet</span>'} · ${r.ingredients.length} ingredients${r.method.length ? ' · ' + r.method.length + ' steps' : ''}</small>
    <small>${p ? `<span class="flag">For ${esc(p.name)}</span>` : '<span class="flag unpaid">Not linked to a product</span>'}${r.status === 'draft' ? ' <span class="flag">Draft</span>' : ''}${r.example ? ' <span class="flag custom">EXAMPLE</span>' : ''}${r.source_file_url ? ' <span class="flag">File</span>' : ''}</small></span>${ic('next')}</a></li>`; }).join('')}</ul>` :
    `<div class="empty card"><p><b>No recipes yet.</b></p><p class="muted">Type a recipe, or upload a photo, PDF, Word file or text file of one. Batches then works out the exact amounts for each week.</p></div>`}
  ${missing.length ? `<section class="card"><h2>Cookies without a recipe</h2><ul class="rows">${missing.map(p => `<li class="row"><span><b>${esc(p.name)}</b><small>Batches can’t scale it until it has a recipe.</small></span><a class="btn small-btn" href="#/recipes/new-for/${esc(p.id)}">Add recipe</a></li>`).join('')}</ul></section>` : ''}`;
}
const unitSel = (u, name = 'i_unit') => `<select name="${name}" aria-label="Unit">${B.UNITS.map(([v, t]) => `<option value="${v}" ${v === (u || '') ? 'selected' : ''}>${t}</option>`).join('')}${u && !B.UNITS.some(x => x[0] === u) ? `<option value="${esc(u)}" selected>${esc(u)}</option>` : ''}</select>`;
const ingRow = (g = {}) => `<div class="ingrow ${g.confidence === 'low' ? 'low' : g.confidence === 'medium' ? 'medium' : ''}" data-ing>
  <input name="i_amount" inputmode="decimal" value="${esc(g.amount == null ? '' : B.amountText(g.amount))}" placeholder="amt" aria-label="Amount">${unitSel(g.unit)}
  <input name="i_name" value="${esc(g.name || '')}" placeholder="ingredient" aria-label="Ingredient" maxlength="120"><input name="i_note" value="${esc(g.note || '')}" placeholder="note" aria-label="Note" maxlength="200">
  <button type="button" class="iconbtn" data-pact="ing-up" aria-label="Move up">↑</button><button type="button" class="iconbtn" data-pact="ing-del" aria-label="Remove">${C.icon('x')}</button>
  ${g.issue || (g.raw && g.confidence !== 'high') ? `<small class="issue">${esc(g.issue || 'Check this line')}${g.raw ? ` · read as: “${esc(g.raw)}”` : ''}</small>` : ''}</div>`;
function recipeFields(r, opts = {}) {
  const ps = products().filter(p => !p.archived);
  return `<section class="card stack"><label class="field"><span>Recipe name</span><input name="name" required maxlength="120" value="${esc(r.name || '')}"></label>
    <label class="field"><span>For which product (Batches uses it for this one)</span><select name="product_id"><option value="">Not linked yet (draft)</option>${ps.map(p => `<option value="${esc(p.id)}" ${p.id === r.product_id ? 'selected' : ''}>${esc(p.name)}${recipeFor(p.id) && recipeFor(p.id).id !== r.id ? ' (has a recipe)' : ''}</option>`).join('')}</select></label>
    <div class="row2 ${opts.yieldLow ? 'low' : ''}"><label class="field"><span>One batch makes</span><input name="yield_qty" inputmode="decimal" value="${esc(r.yield_qty == null ? '' : r.yield_qty)}" placeholder="24"></label>
    <label class="field"><span>&nbsp;</span><select name="yield_unit"><option value="cookies" ${r.yield_unit !== 'dozen' ? 'selected' : ''}>cookies</option><option value="dozen" ${r.yield_unit === 'dozen' ? 'selected' : ''}>dozen</option></select></label>
    <label class="field"><span>Cookie weight (g, optional)</span><input name="cookie_weight_g" inputmode="decimal" value="${esc(r.cookie_weight_g == null ? '' : r.cookie_weight_g)}"></label></div>
    ${opts.yieldNote ? `<p class="small issue">${esc(opts.yieldNote)}</p>` : ''}</section>
  <section class="card stack"><h2>Ingredients</h2><p class="small muted">Amount for ONE batch. Fractions are fine (1 1/2, ½). Leave the amount blank for “as needed”.</p>
    <div id="ings">${(r.ingredients || []).map(ingRow).join('') || ingRow()}</div><button type="button" class="linkbtn" data-pact="ing-add">+ Add an ingredient</button></section>
  <section class="card stack"><h2>Method</h2><label class="field"><span>One step per line</span><textarea name="method" rows="6">${esc((r.method || []).join('\n'))}</textarea></label>
    <label class="field"><span>Notes</span><textarea name="notes" rows="2" maxlength="2000">${esc(r.notes || '')}</textarea></label>
    ${r.source_file_url ? `<p class="small">Original file: <a href="${esc(r.source_file_url)}" target="_blank" rel="noopener">${esc(r.source_file_name || 'open')}</a> (private, in your Recipes folder)</p>` : ''}</section>`;
}
function recipeEditor(r, forPid) {
  const isNew = !r; r = r || { name: forPid && prod(forPid) ? prod(forPid).name : '', product_id: forPid || '', yield_unit: 'cookies', ingredients: [], method: [] };
  return C.header(isNew ? 'New recipe' : esc(r.name), r.example ? 'EXAMPLE recipe: made up, delete it when you add your own' : '', { back: '#/recipes' }) + `
  <form data-pform="recipe" data-id="${esc(r.id || '')}" class="stack editor">${recipeFields(r)}
    <div class="savebar"><button class="btn primary big" type="submit">Save recipe</button>${isNew ? '' : `<button type="button" class="btn danger" data-pact="del-recipe" data-id="${esc(r.id)}">Delete</button>`}</div></form>`;
}
function recipeReview() {
  const rv = C.S.review; if (!rv) { setTimeout(() => C.go('#/recipes'), 0); return ''; }
  const p = rv.parsed, low = p.ingredients.filter(g => g.confidence !== 'high').length;
  const draft = { name: p.name || (rv.product_id && prod(rv.product_id) ? prod(rv.product_id).name : ''), product_id: rv.product_id || '', yield_qty: p.yield_qty, yield_unit: p.yield_unit, ingredients: p.ingredients, method: p.method, notes: (p.notes || []).join('\n'), source_file_url: rv.file_url, source_file_name: rv.file_name };
  return C.header('Check the recipe', rv.file_name ? esc(rv.file_name) : 'From pasted text', { back: '#/recipes' }) + `
  ${rv.warning ? `<div class="note warn">${ic('alert')} ${esc(rv.warning)}</div>` : ''}
  <div class="note">${p.ingredients.length} ingredient${p.ingredients.length === 1 ? '' : 's'} and ${p.method.length} step${p.method.length === 1 ? '' : 's'} found.${low ? ` <b>${low} line${low > 1 ? 's' : ''} to check</b> (highlighted).` : ''} Nothing is saved until you tap Save.</div>
  <form data-pform="review" class="stack editor">${recipeFields(draft, { yieldLow: p.yield_confidence !== 'high', yieldNote: p.yield_issue || (p.yield_text ? 'Read as: “' + p.yield_text + '”' : '') })}
    ${p.unparsed.length ? `<section class="card stack"><h2>Lines that were not understood</h2><p class="small muted">Add any that matter, or ignore them.</p><ul class="rows">${p.unparsed.map((l, i) => `<li class="row unparsed"><span>${esc(l)}</span><span><button type="button" class="btn small-btn" data-pact="un-ing" data-i="${i}">Ingredient</button> <button type="button" class="btn small-btn" data-pact="un-step" data-i="${i}">Step</button></span></li>`).join('')}</ul></section>` : ''}
    ${rv.text ? `<details class="card"><summary>Text read from the file</summary><pre class="rawtext">${esc(rv.text)}</pre></details>` : ''}
    <section class="card confirm"><label class="check"><input type="checkbox" name="yield_ok" required><span class="box" aria-hidden="true">${C.icon('check')}</span><span class="lbl"><b>I checked the yield:</b> one batch of this recipe makes the amount above.</span></label></section>
    <div class="savebar"><button class="btn primary big" type="submit">Save recipe</button><a class="btn" href="#/recipes">Cancel</a></div></form>`;
}
function readRecipeForm(f) {
  const ings = [], errs = [];
  [...f.querySelectorAll('[data-ing]')].forEach((row, i) => {
    const amt = row.querySelector('[name=i_amount]').value, name = row.querySelector('[name=i_name]').value.trim(), n = B.parseAmount(amt);
    if (!name && !amt.trim()) return;
    if (Number.isNaN(n)) errs.push('Line ' + (i + 1) + ': “' + amt + '” is not an amount.');
    ings.push({ amount: n, unit: row.querySelector('[name=i_unit]').value, name, note: row.querySelector('[name=i_note]').value.trim() });
  });
  const yq = B.parseAmount(f.yield_qty.value);
  return { errs, recipe: { name: f.elements.name.value.trim(), product_id: f.product_id.value, yield_qty: Number.isNaN(yq) ? f.yield_qty.value : yq, yield_unit: f.yield_unit.value, cookie_weight_g: f.cookie_weight_g.value.trim(),
    ingredients: ings, method: f.method.value.split('\n').map(s => s.trim()).filter(Boolean), notes: f.notes.value.trim(), status: f.product_id.value ? 'active' : 'draft' } };
}
async function uploadRecipeFile(file, pid) {
  if (file.size > 10 * 1024 * 1024) return C.toast('That file is too big (10 MB at most).', true);
  if (!navigator.onLine) return C.toast('Uploading a recipe needs a connection.', true);
  try {
    let data, mime = file.type || '';
    if (/^image\//.test(mime) || /\.(heic|heif)$/i.test(file.name)) {
      try { const { img, url } = await fileToImage(file); const c = await compressImage(img, null, 2400, 6 * 1024 * 1024); URL.revokeObjectURL(url); data = c.b64; mime = 'image/jpeg'; }   // also turns iPhone HEIC into JPEG for the text reader
      catch { data = await toB64(file); mime = /\.(heic|heif)$/i.test(file.name) ? 'image/heic' : mime; }
    } else {
      data = await toB64(file);
      if (!mime) mime = /\.pdf$/i.test(file.name) ? 'application/pdf' : /\.docx$/i.test(file.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'text/plain';
    }
    C.toast('Reading the recipe… this can take a few seconds.');
    const r = await C.api.call('uploadRecipe', { data, mime, file_name: file.name || 'recipe', product_id: pid || '' });
    C.S.review = Object.assign({}, r.result, { product_id: pid || r.result.product_id || '', from_upload: true });
    if (r.snapshot) C.S.snap = r.snapshot;
    C.go('#/recipes/review'); C.render();
  } catch (e) { C.toast(e.message, true); }
}

/* ================= Batches ================= */
export function vBatches() {
  const S = C.S, st = S.snap.settings || {};
  if (S.batchExtra == null) S.batchExtra = Number(st.BATCH_EXTRA_PERCENT) || 0;
  if (S.batchWhole == null) S.batchWhole = st.BATCH_ROUND_WHOLE === true;
  const bake = C.O.bakeList(S.snap, S.week, { includeReview: S.includeReview }), plan = B.batchPlan(bake, recipes(), { extraPct: S.batchExtra, roundWhole: S.batchWhole }), w = C.O.weekDays(S.snap, S.week);
  const totalCookies = plan.cards.reduce((n, c) => n + c.needed, 0);
  return C.header('Batches', 'Exact amounts for ' + esc(C.O.fmtDay(w.pickup, true)) + ' · bake by ' + esc(C.O.fmtDay(w.bake)), { tools: `<button class="iconbtn" data-act="print" aria-label="Print">${ic('print')}</button>` }) + C.weekBar() + `
  <div class="batch-opts"><label class="toggle"><input type="checkbox" data-pchange="whole" ${S.batchWhole ? 'checked' : ''}><span></span> Round up to whole batches</label>
    <label class="field small-field inline"><span>Extra %</span><input type="number" min="0" max="100" step="1" inputmode="numeric" value="${esc(S.batchExtra)}" data-pchange="extra" aria-label="Extra cookies, percent"></label>
    <label class="toggle"><input type="checkbox" data-act-change="incl-review" ${S.includeReview ? 'checked' : ''}><span></span> Include custom requests not approved yet</label></div>
  <div class="summary-row"><div><b>${totalCookies}</b><span>cookies to bake</span></div><div><b>${plan.cards.length}</b><span>kinds</span></div><div class="${plan.missing ? 'alert' : ''}"><b>${plan.missing}</b><span>need a recipe</span></div></div>
  ${!plan.cards.length ? `<p class="empty">No cookies on the bake list for this week yet.</p>` : ''}
  <section class="grid bake">${plan.cards.map(c => batchCard(c)).join('')}</section>
  ${plan.others.length ? `<p class="small muted">Also on the list (not cookies): ${plan.others.map(o => esc(o.name) + (o.qty ? ' × ' + o.qty : '')).join(', ')}</p>` : ''}
  ${plan.shopping.length ? `<section class="card shopping"><h2>Shopping list for the week</h2><p class="small muted">Everything above added together${S.batchWhole ? ' (whole batches)' : ''}.</p>
    <ul class="checks">${plan.shopping.map(i => `<li><label class="check"><input type="checkbox"><span class="box" aria-hidden="true">${C.icon('check')}</span><span class="lbl"><b>${esc(i.text)}</b> ${esc(i.name)} <small class="muted">${esc(i.from.join(', '))}</small></span></label></li>`).join('')}</ul></section>` : ''}`;
}
function batchCard(c) {
  const head = `<header><h2>${esc(c.name)}</h2></header><div class="bakebig"><b>${c.needed}</b> cookies <span class="muted">${c.needed !== c.ordered ? '(' + c.ordered + ' ordered + extra)' : 'ordered'}</span></div>`;
  if (!c.recipe) return `<article class="card bakecard batch norecipe">${head}<p>No recipe for ${esc(c.name)} yet, so the amounts can’t be worked out.</p>
    <div class="actionsbar"><a class="btn primary" href="#/recipes/new-for/${esc(c.product_id)}">Add recipe</a><label class="btn filebtn">Upload file<input type="file" accept="image/*,.pdf,.docx,.txt" data-pfile="recipe" data-id="${esc(c.product_id)}" class="sr"></label></div></article>`;
  const s = c.scaled;
  if (s.error) return `<article class="card bakecard batch norecipe">${head}<p>The recipe “${esc(c.recipe.name)}” has no yield yet.</p><a class="btn" href="#/recipes/${esc(c.recipe.id)}">Add the yield</a></article>`;
  return `<article class="card bakecard batch">${head}
    <p class="small"><b>${s.batches ? s.batches + ' whole batch' + (s.batches > 1 ? 'es' : '') : '× ' + s.factor + ' batch'}</b> of “${esc(c.recipe.name)}” (one batch makes ${s.base})${s.batches ? ` · makes ${s.makes}${s.spare ? ', ' + s.spare + ' spare' : ''}` : ''}</p>
    <table class="ingtable"><thead><tr><th>Amount</th><th>Ingredient</th></tr></thead><tbody>${s.lines.map(l => `<tr><td class="amt"><b>${esc(l.text)}</b>${l.hint ? `<small>${esc(l.hint)}</small>` : ''}</td><td>${esc(l.name)}${l.note ? ` <small class="muted">${esc(l.note)}</small>` : ''}<small class="muted base">1 batch: ${l.base == null ? 'as needed' : esc(B.amountText(l.base)) + ' ' + esc(l.unit)}</small></td></tr>`).join('')}</tbody></table>
    ${s.missing ? `<p class="small warn-text">${s.missing} ingredient${s.missing > 1 ? 's have' : ' has'} no amount in the recipe (shown as “as needed”).</p>` : ''}
    ${c.recipe.method.length ? `<details class="method"><summary>Method (${c.recipe.method.length} steps)</summary><ol>${c.recipe.method.map(m => `<li>${esc(m)}</li>`).join('')}</ol></details>` : ''}</article>`;
}

/* ================= events ================= */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-pact]'); if (!el || !C) return;
  e.preventDefault(); const a = el.dataset.pact, S = C.S;
  if (a === 'up' || a === 'down') {
    const list = products().filter(p => S.showArchived || !p.archived).sort((x, y) => x.sort - y.sort).map(p => p.id), i = list.indexOf(el.dataset.id), j = a === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]];
    return C.run(() => C.api.call('reorderProducts', { order: list }), 'Order saved.');
  }
  if (a === 'add-size') return $('#sizes').insertAdjacentHTML('beforeend', sizeRow({}));
  if (a === 'del-size') return el.closest('[data-size]').remove();
  if (a === 'archive') { const on = el.dataset.on === '1'; if (on && !confirm('Archive this product? It disappears from the website and app, but old orders keep it.')) return; return C.run(() => C.api.call('archiveProduct', { product_id: el.dataset.id, archived: on }), on ? 'Archived.' : 'Restored.'); }
  if (a === 'main-photo' || a === 'remove-photo') {
    const p = prod(C.S.arg), all = [p.photo].concat(p.photos || []).filter(Boolean).map(x => x.file), f = el.dataset.file;
    if (a === 'remove-photo' && !confirm('Take this photo off the product? (The picture stays in your Drive folder.)')) return;
    const rest = all.filter(x => x !== f), main = a === 'main-photo' ? f : (all[0] === f ? (rest[0] || '') : all[0]);
    return C.run(() => C.api.call('setPhotos', { product_id: p.id, main, extra: (a === 'main-photo' ? rest : rest).filter(x => x !== main) }), a === 'main-photo' ? 'Main photo changed.' : 'Photo removed.');
  }
  if (a === 'ing-add') { $('#ings').insertAdjacentHTML('beforeend', ingRow({})); $('#ings').lastElementChild.querySelector('[name=i_amount]').focus(); return; }
  if (a === 'ing-del') return el.closest('[data-ing]').remove();
  if (a === 'ing-up') { const r = el.closest('[data-ing]'), p = r.previousElementSibling; if (p) r.parentNode.insertBefore(r, p); return; }
  if (a === 'un-ing' || a === 'un-step') {
    const line = S.review.parsed.unparsed[+el.dataset.i];
    if (a === 'un-ing') $('#ings').insertAdjacentHTML('beforeend', ingRow({ name: line, confidence: 'low', issue: 'Added from the lines that were not understood. Type the amount.' }));
    else { const t = document.querySelector('[name=method]'); t.value = (t.value ? t.value + '\n' : '') + line; }
    el.closest('li').remove(); return;
  }
  if (a === 'del-recipe') { if (!confirm('Delete this recipe? (An uploaded original file stays in your Recipes folder.)')) return; const r = await C.run(() => C.api.call('deleteRecipe', { recipe_id: el.dataset.id }), 'Recipe deleted.'); if (r) C.go('#/recipes'); return; }
  if (a === 'paste-recipe') {
    return C.openSheet('Paste a recipe', `<label class="field"><span>Paste or type the whole recipe</span><textarea name="text" rows="12" required placeholder="Name&#10;Makes 24 cookies&#10;Ingredients&#10;1 cup butter&#10;…&#10;Method&#10;1. …"></textarea></label><button class="btn primary big" type="submit">Read it</button>`, async els => {
      const r = await C.run(() => C.api.call('parseRecipe', { text: els.text.value }), '');
      if (r) { C.S.review = { parsed: r.result.parsed, text: els.text.value, from_upload: true }; C.go('#/recipes/review'); }
    });
  }
});
document.addEventListener('change', e => {
  const el = e.target; if (!C) return;
  if (el.dataset.pfile === 'photo') { const files = [...el.files]; el.value = ''; if (files.length) cropSheet(files.shift(), el.dataset.id, files); return; }
  if (el.dataset.pfile === 'recipe') { const f = el.files[0]; el.value = ''; if (f) uploadRecipeFile(f, el.dataset.id || ''); return; }
  if (el.dataset.pchange === 'arch') { C.S.showArchived = el.checked; return C.render(); }
  if (el.dataset.pchange === 'whole') { C.S.batchWhole = el.checked; return C.render(); }
  if (el.dataset.pchange === 'extra') { C.S.batchExtra = Math.max(0, Math.min(100, Number(el.value) || 0)); return C.render(); }
  if (el.name === 'availability' && el.closest('[data-pform=product]')) { const box = $('.special-box'); if (box) box.classList.toggle('on', el.value === 'limited'); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!f.dataset || !f.dataset.pform || !C) return;
  e.preventDefault(); const k = f.dataset.pform;
  if (k === 'advance') return C.run(() => C.api.call('updateSettings', { ADVANCE_WEEKS: Number(f.ADVANCE_WEEKS.value) }), 'Saved.');
  if (k === 'week') return C.run(() => C.api.call('setWeek', { week_start: f.dataset.week, paused: f.paused.checked, note: f.note.value.trim(), stock_dozens: f.stock.value.trim() }), f.paused.checked ? 'Week paused.' : 'Week saved.');
  if (k === 'product') {
    const r = await C.run(() => C.api.call('saveProduct', { product_id: f.dataset.id, product: readProductForm(f) }), f.dataset.id ? 'Saved.' : 'Product added.');
    if (r && r.result && r.result.created) C.go('#/products/' + r.result.product_id);
    return;
  }
  if (k === 'recipe' || k === 'review') {
    const { errs, recipe } = readRecipeForm(f); if (errs.length) return C.toast(errs[0], true);
    if (f.dataset.id) recipe.id = f.dataset.id;
    const args = { recipe };
    if (k === 'review') {
      const rv = C.S.review || {}; Object.assign(recipe, { from_upload: true, source_file_id: rv.file_id || '', source_file_url: rv.file_url || '', source_file_name: rv.file_name || '', source: rv.file_id ? 'upload' : 'pasted text' });
      if (!f.yield_ok.checked) return C.toast('Please confirm the yield first.', true);
      args.yield_confirmed = true;
    }
    const r = await C.run(() => C.api.call('saveRecipe', args), 'Recipe saved. Batches uses it now.');
    if (r) { C.S.review = null; C.go(recipe.product_id ? '#/batches' : '#/recipes'); }
  }
});
