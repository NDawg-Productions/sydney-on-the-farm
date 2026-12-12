/* Order request form. Builds a clean JSON payload (see ORDER_PAYLOAD.md) and POSTs it to
   window.SOTF_CONFIG.ORDER_ENDPOINT. If the endpoint is empty it shows an "Online ordering coming soon" note, hides the form and sends nothing. */
(function () {
  var S = window.SOTF, CFG = window.SOTF_CONFIG || {};
  var form = document.getElementById('order-form'), linesEl = document.getElementById('order-lines');
  var soon = document.getElementById('soon-note'), ok = document.getElementById('ok-note'), fail = document.getElementById('fail-note');
  var products = [], byId = {}, ordering = null;
  var LEAD = Number(CFG.MIN_LEAD_DAYS); if (!(LEAD >= 0)) LEAD = 0;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  /* Custom Orders: more than the threshold (3 dozen) switches the form to a Custom Order request that Sydney always approves.
     The rules come from the Sheet (ordering.custom_orders); without them (older backend) the form behaves as before. */
  function customCfg() { var c = ordering && ordering.custom_orders; return c && c.enabled ? c : null; }
  function cartDozens() {
    var t = 0;
    Array.prototype.forEach.call(linesEl.querySelectorAll('[data-q]'), function (inp) {
      var q = parseFloat(inp.value); if (!(q > 0)) return;
      var p = byId[inp.getAttribute('data-q')]; if (p) t += S.lineDozens(p, null, q);
    });
    return S.roundQty(t);
  }
  function isCustomNow() { var c = customCfg(); return !!c && cartDozens() > c.threshold_dozens + 1e-9; }
  function leadDays() { return isCustomNow() ? customCfg().min_lead_days : LEAD; }
  function dozensText(n) { return S.roundQty(n) + ' dozen'; }
  function noticeText(days) { return days % 7 === 0 ? (days / 7 === 1 ? '1 week' : (days / 7) + ' weeks') : days + ' days'; }
  function minNeededBy() { var t = new Date(); t.setDate(t.getDate() + leadDays()); return ymd(t); }
  function niceDate(iso) {
    var p = (iso || '').split('-');
    if (p.length !== 3) return iso;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return d.toLocaleDateString('en-CA', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  }

  /* date: today + MIN_LEAD_DAYS (default 0), moved forward to the pickup weekday (Thursday), same as the app */
  function pickupDay() { return (ordering && ordering.pickup_day) || CFG.PICKUP_DAY || ''; }
  function locations() { return (ordering && ordering.pickup_locations && ordering.pickup_locations.length) ? ordering.pickup_locations : (CFG.PICKUP_LOCATIONS || []); }
  var d = document.getElementById('pickup_date');
  /* Weeks (backend 1.1+): ordering.weeks lists the weeks customers can book (up to ADVANCE_WEEKS ahead), each open, paused or full.
     Without it (older backend) the form keeps the plain date box and this week's numbers. Custom orders always use the date box. */
  function liveWeeks() { return ordering && Array.isArray(ordering.weeks) && ordering.weeks.length ? ordering.weeks : null; }
  function useWeeks() { return !!liveWeeks() && !isCustomNow(); }
  function chosenWeek() { var ws = liveWeeks(), v = d.value; return ws ? ws.filter(function (w) { return w.pickup_date === v; })[0] || null : null; }
  function openWeeks() { return (liveWeeks() || []).filter(function (w) { return w.status === 'open'; }); }
  function weekLeft() {
    if (!ordering || ordering.unlimited) return null;
    if (liveWeeks()) { var w = chosenWeek(); return w ? (w.status === 'open' && w.remaining_dozens != null ? w.remaining_dozens : (w.status === 'open' ? null : 0)) : null; }
    return ordering.remaining_dozens != null ? ordering.remaining_dozens : null;
  }
  function weekText() { var w = useWeeks() && chosenWeek(); return w ? 'for ' + w.label : 'this week'; }
  function weekOK(p) { return !useWeeks() || !Array.isArray(p.orderable_weeks) || p.orderable_weeks.indexOf(d.value) >= 0; }
  function renderWeeks() {
    var box = document.getElementById('week-picker'), hint = document.getElementById('week-hint'), dh = document.getElementById('pickup_date-hint');
    var lbl = document.querySelector('label[for="pickup_date"]');
    if (!box) return;
    if (!useWeeks()) { box.hidden = true; box.innerHTML = ''; d.hidden = false; if (hint) hint.hidden = true; if (dh) dh.hidden = false; if (lbl) lbl.textContent = 'Pickup / delivery date'; return; }
    var open = openWeeks();
    if (!chosenWeek() || chosenWeek().status !== 'open') { if (open.length) d.value = open[0].pickup_date; }
    d.hidden = true; box.hidden = false; if (dh) dh.hidden = true; if (lbl) lbl.textContent = 'Pickup / delivery week';
    box.innerHTML = liveWeeks().map(function (w) {
      var on = w.pickup_date === d.value && w.status === 'open', sub;
      if (w.status === 'paused') sub = 'Not baking' + (w.note ? ': ' + w.note : '');
      else if (w.status === 'full') sub = 'Fully booked';
      else sub = w.remaining_dozens == null ? 'Open' : (S.roundQty(w.remaining_dozens) + ' dozen left');
      return '<button type="button" class="week-chip is-' + S.esc(w.status) + (on ? ' is-on' : '') + '" data-week="' + S.esc(w.pickup_date) + '" role="radio" aria-checked="' + on + '"' +
        (w.status !== 'open' ? ' disabled aria-disabled="true"' : '') + '><b>' + S.esc(w.label) + '</b><span>' + S.esc(sub) + '</span></button>';
    }).join('');
    if (hint) {
      hint.hidden = false;
      var n = ordering.advance_weeks || liveWeeks().length;
      hint.textContent = (open.length ? 'Pickup and delivery are on ' + (pickupDay() || 'Thursday') + 's. You can order up to ' + n + (n === 1 ? ' week' : ' weeks') + ' ahead; each week closes at the end of ' + (ordering.close_day || 'Tuesday') + ' before pickup.' : 'No week is open for orders right now.');
    }
  }
  function nextPickupOnOrAfter(iso, weekdayName) {
    var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var want = names.indexOf(weekdayName);
    if (want < 0) return iso;
    var p = iso.split('-'), dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var ahead = (want - dt.getDay() + 7) % 7;
    dt.setDate(dt.getDate() + ahead);
    return ymd(dt);
  }
  var dateTouched = false;
  d.addEventListener('change', function () { dateTouched = true; });
  function setDateMin() {
    var min = minNeededBy();
    if (pickupDay()) min = nextPickupOnOrAfter(min, pickupDay());
    d.min = min;
    if (pickupDay()) { d.step = '7'; if (!d.value || d.value < min || !dateTouched) d.value = min; }
    var early = document.getElementById('earliest-date'); if (early) early.textContent = niceDate(min);
    var dn = document.getElementById('pickup-day-name'); if (dn && pickupDay()) dn.textContent = pickupDay();
    renderWeeks();
  }
  function renderLocations() {
    var box = document.getElementById('location-opts'); if (!box) return;
    var keep = (form.querySelector('[name="location"]:checked') || {}).value;
    box.innerHTML = locations().map(function (l) {
      return '<label class="method-opt"><input type="radio" name="location" value="' + S.esc(l.id) + '"' + (keep === l.id ? ' checked' : '') + '><span>' + S.esc(l.label) + '<br><span class="small muted">' + S.esc(pickupDay() ? pickupDay() + 's, ' : '') + S.esc(l.times || '') + '</span></span></label>';
    }).join('');
  }
  function syncMethod() {
    var m = chosenMethod(), lf = document.getElementById('location-field'), dn = document.getElementById('delivery-note'), da = document.getElementById('delivery-area-field');
    if (lf) lf.hidden = m !== 'pickup';
    if (dn) dn.hidden = m !== 'delivery';
    if (da) da.hidden = m !== 'delivery';
    updateTotals();
  }
  function renderDeliveryAreas() {
    var box = document.getElementById('delivery-area-opts'); if (!box) return;
    var keep = (form.querySelector('[name="delivery_area"]:checked') || {}).value;
    box.innerHTML = S.deliveryAreas().map(function (a) {
      return '<label class="method-opt"><input type="radio" name="delivery_area" value="' + S.esc(a.id) + '"' + (keep === a.id ? ' checked' : '') + '><span>' + S.esc(a.label) + '</span></label>';
    }).join('');
  }
  function chosenDeliveryArea() {
    var el = form && form.querySelector('[name="delivery_area"]:checked');
    return el && el.value ? el.value : '';
  }
  setDateMin(); renderLocations(); renderDeliveryAreas(); syncMethod();

  if (CFG.ORDER_ENDPOINT) { if (soon) soon.hidden = true; if (form) form.hidden = false; }
  else { if (soon) soon.hidden = false; if (form) form.hidden = true; }

  function remainingFor(slug) {
    var left = weekLeft();
    var cc = customCfg();
    if (cc) left = cc.max_dozens > 0 ? cc.max_dozens : null;      /* custom orders are not limited by this week's dozens; the form stops at the custom-order maximum */
    if (left == null) return null;
    var used = 0;
    Array.prototype.forEach.call(linesEl.querySelectorAll('[data-q]'), function (inp) {
      if (inp.getAttribute('data-q') === slug) return;
      var q = parseFloat(inp.value); if (!(q > 0)) return;
      var p = byId[inp.getAttribute('data-q')]; if (!p) return;
      used += S.lineDozens(p, null, q);
    });
    return S.roundQty(left - used);
  }
  function lineHtml(p, cartLine) {
    var qty = cartLine ? cartLine.quantity : 0;
    var seas = p.availability === 'seasonal' ? ' <span class="badge badge-seasonal">Seasonal</span>' : '';
    if (p.special || p.badge) seas += ' <span class="badge badge-special">' + S.esc(p.badge || 'Limited time') + '</span>';   /* only shown while the season is on */
    var stepped = S.usesQtyStep(p);
    var opt = '';
    if (!stepped && p.options && p.options.length) {
      opt = '<select aria-label="Size for ' + S.esc(p.name) + '" data-opt="' + S.esc(p.slug) + '">' +
        p.options.map(function (o) { return '<option value="' + S.esc(o.id) + '"' + (cartLine && cartLine.option_id === o.id ? ' selected' : '') + '>' + S.esc(o.label) + '</option>'; }).join('') + '</select>';
    }
    var price = S.packPrices(p) ? S.packPriceText(p) : ((!stepped && p.options && p.options.length) ? S.priceText(p.options[0].price != null ? p.options[0].price : p.price) : S.priceText(p.price));
    if (stepped && qty > 0 && S.packPrices(p)) {
      var lt = S.lineTotal(p, null, qty);
      if (lt != null) price += ' · ' + S.priceText(lt) + ' for ' + S.esc(S.qtyLabel(qty, p));
    }
    var qtyCtrl, left = remainingFor(p.slug);
    if (stepped) {
      var choices = S.qtyChoices(p, null, left), label = S.usesQtyStep(p) && p.dozens_per_unit === 1 ? 'Amount' : 'Qty';
      if (qty && choices && choices.indexOf(S.roundQty(qty)) < 0) {
        if (choices.length && qty > choices[choices.length - 1]) qty = choices[choices.length - 1];
        else qty = 0;
      }
      qtyCtrl = '<label class="small" style="margin:0" for="q-' + S.esc(p.slug) + '">' + label + '</label>' +
        '<select id="q-' + S.esc(p.slug) + '" data-q="' + S.esc(p.slug) + '" aria-label="Amount of ' + S.esc(p.name) + '">' +
        '<option value="0"' + (!qty ? ' selected' : '') + '>None</option>' +
        (choices || []).map(function (q) { return '<option value="' + q + '"' + (S.roundQty(qty) === q ? ' selected' : '') + '>' + S.esc(S.qtyLabel(q, p)) + '</option>'; }).join('') +
        '</select>' + (choices && !choices.length ? '<span class="small muted">Not enough left ' + S.esc(weekText()) + ' for this item.</span>' : '');
    } else {
      var max = left == null ? 99 : S.maxQtyForRemaining(p, null, left);
      qtyCtrl = '<label class="small" style="margin:0" for="q-' + S.esc(p.slug) + '">Qty</label>' +
        '<input type="number" min="0" max="' + max + '" step="1" inputmode="numeric" id="q-' + S.esc(p.slug) + '" data-q="' + S.esc(p.slug) + '" value="' + qty + '">';
    }
    return '<li class="order-line"><div><div class="nm">' + S.esc(p.name) + seas + '</div><div class="sub">' + price + '</div></div>' +
      '<div class="ctrls">' + opt + qtyCtrl + '</div></li>';
  }

  function currentLine(p) {
    var inp = document.getElementById('q-' + p.slug);
    var q = inp ? parseFloat(inp.value) : 0;
    var sel = linesEl.querySelector('[data-opt="' + p.slug + '"]');
    return { product_id: p.slug, option_id: sel ? sel.value : null, quantity: q > 0 ? q : 0 };
  }
  function render(keep) {
    var cart = keep ? products.filter(S.isOrderable).filter(function (p) { return !!document.getElementById('q-' + p.slug); }).map(currentLine).filter(function (l) { return l.quantity > 0; }) : S.getCart();
    var orderable = products.filter(S.isOrderable).filter(weekOK);
    var focusId = document.activeElement && document.activeElement.id;
    linesEl.innerHTML = orderable.map(function (p) {
      var cl = cart.filter(function (l) { return l.product_id === p.slug; })[0];
      return lineHtml(p, cl);
    }).join('');
    if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus();
    updateTotals();
  }
  function updateTotals() {
    var box = document.getElementById('order-totals'); if (!box) return;
    var items = [];
    Array.prototype.forEach.call(linesEl.querySelectorAll('[data-q]'), function (inp) {
      var q = parseFloat(inp.value); if (!q || q <= 0) return;
      var p = byId[inp.getAttribute('data-q')]; if (!p) return;
      items.push({ line_total: S.lineTotal(p, null, q) });
    });
    updateMode();
    if (!items.length) { box.hidden = true; return; }
    var tot = S.orderTotals(items, chosenMethod(), chosenDeliveryArea());
    box.hidden = false;
    var sub = document.getElementById('subtotal-amt'); if (sub) sub.innerHTML = tot.subtotal != null ? S.priceText(tot.subtotal) : S.priceText(null);
    var dline = document.getElementById('delivery-fee-line'), damt = document.getElementById('delivery-fee-amt');
    if (dline) dline.hidden = chosenMethod() !== 'delivery';
    if (damt) damt.textContent = tot.delivery_pending ? 'Sydney will confirm' : (tot.delivery_fee === 0 ? 'Free' : (tot.delivery_fee != null ? S.priceText(tot.delivery_fee).replace(/<[^>]+>/g, '') : 'Sydney will confirm'));
    var tamt = document.getElementById('total-amt');
    if (tamt) tamt.innerHTML = tot.total_known ? S.priceText(tot.total) : (tot.subtotal != null && tot.delivery_pending ? S.priceText(tot.subtotal) + ' + delivery' : S.priceText(null));
  }
  linesEl.addEventListener('change', function (e) { if (e.target && e.target.getAttribute('data-q')) render(true); });

  var modeBlock = false;
  function updateMode() {
    var c = customCfg(), custom = isCustomNow(), dz = cartDozens(), msg = '';
    var note = document.getElementById('custom-note'), hint = document.getElementById('custom-hint');
    if (hint) {
      if (!c) hint.hidden = true;
      else {
        hint.hidden = false;
        hint.textContent = (c.auto_confirm ? 'Orders up to ' + dozensText(c.threshold_dozens) + ' are confirmed right away. ' : '') + 'Orders over ' + dozensText(c.threshold_dozens) +
          ' are custom orders: Sydney reviews every one and emails you the payment link once she approves it (about ' + noticeText(c.min_lead_days) + '\u2019 notice).' +
          (c.anytime ? ' Custom orders can be requested any day.' : '');
      }
    }
    if (note) {
      note.hidden = !custom;
      var nt = document.getElementById('custom-note-text');
      if (custom && nt) nt.textContent = 'Sydney reviews every custom order. She will email you the payment link once she approves it, so nothing is confirmed or charged yet. Please choose a date at least ' + c.min_lead_days + ' days away.';
    }
    var cd = document.getElementById('custom-date-hint'); if (cd) { cd.hidden = !custom; var cdn = document.getElementById('custom-days'); if (cdn && c) cdn.textContent = c.min_lead_days; }
    /* sizes that can't be ordered */
    modeBlock = false;
    if (custom && c.max_dozens > 0 && dz > c.max_dozens + 1e-9) { msg = 'Custom orders on this form go up to ' + dozensText(c.max_dozens) + '. Please reduce your order, or email ' + (CFG.CONTACT_EMAIL || 'orders@sydneyonthefarm.ca') + ' about a larger one.'; modeBlock = true; }
    else if (!custom && ordering && weekLeft() != null && ordering.open !== false && dz > weekLeft() + 1e-9) {
      msg = weekLeft() > 0 ? 'Only ' + dozensText(weekLeft()) + ' left ' + weekText() + '. Please reduce your order.' : 'The dozens ' + weekText() + ' are spoken for. Please choose another week.'; modeBlock = true;
    }
    var er = document.getElementById('items-err'); if (er && (msg || er.getAttribute('data-mode'))) { er.textContent = msg; if (msg) er.setAttribute('data-mode', '1'); else er.removeAttribute('data-mode'); }
    if (typeof setDateMin === 'function' && d) { var wasTouched = dateTouched; setDateMin(); dateTouched = wasTouched; }
    refreshSubmit();
  }
  function refreshSubmit() {
    var btn = document.getElementById('submit-btn'), hintEl = document.getElementById('submit-hint'); if (!btn) return;
    var c = customCfg(), custom = isCustomNow(), closed = !!(ordering && ordering.open === false);
    var customOK = custom && !!c && c.anytime && !(ordering && ordering.paused);
    var auto = !!(c && c.auto_confirm);
    btn.disabled = (closed && !customOK) || modeBlock;
    if (custom) btn.textContent = 'Send my custom order request';
    else if (closed) btn.textContent = ordering.sold_out ? 'Sold out this week' : (ordering.message_short || 'Orders closed');
    else btn.textContent = auto ? 'Place my order' : 'Send my order request';
    if (hintEl) hintEl.textContent = custom ? "No payment is taken on this page. Sydney reviews every custom order and will email you a Square payment link with your total once she approves it."
      : (auto ? "No payment is taken on this page. Your order is confirmed right away, and you'll get a Square payment link with your total on the next screen and by email."
              : "No payment is taken on this page. After Sydney confirms your order, she'll email you a Square payment link with your total.");
  }

  function collectItems() {
    var items = [];
    Array.prototype.forEach.call(linesEl.querySelectorAll('[data-q]'), function (inp) {
      var q = parseFloat(inp.value); if (!q || q <= 0) return;
      var slug = inp.getAttribute('data-q'), p = byId[slug], sel = linesEl.querySelector('[data-opt="' + slug + '"]');
      var opt = null;
      if (sel) { opt = (p.options || []).filter(function (o) { return o.id === sel.value; })[0] || null; }
      items.push({
        product_id: slug, name: p.name, option_id: opt ? opt.id : null, option_label: opt ? opt.label : null,
        quantity: q, unit_price: opt && opt.price != null ? opt.price : (p.price != null ? p.price : null)
      });
    });
    return items;
  }

  function val(id) { return (document.getElementById(id).value || '').trim(); }
  function setErr(id, msg) { var el = document.getElementById(id + '-err'); if (el) el.textContent = msg || ''; }
  function chosenLocation() { var el = form.querySelector('[name="location"]:checked'); return el && el.value ? el.value : ''; }
  function chosenMethod() {
    var el = form.querySelector('[name="method"]:checked');
    return el && el.value ? el.value : 'pickup';
  }

  function validate(items) {
    var good = true;
    setErr('items', ''); setErr('name', ''); setErr('email', ''); setErr('pickup_date', ''); setErr('phone', '');
    if (!items.length) { setErr('items', 'Please choose at least one item (set a quantity of 1 or more).'); good = false; }
    if (!val('name')) { setErr('name', 'Please tell us your name.'); good = false; }
    var em = val('email');
    if (!em) { setErr('email', 'Please give us an email so we can send your order updates.'); good = false; }
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { setErr('email', 'That email address doesn\'t look right.'); good = false; }
    setErr('location', '');
    var date = val('pickup_date'), min = minNeededBy();
    var wk = useWeeks() ? chosenWeek() : null;
    if (useWeeks() && (!wk || wk.status !== 'open')) { setErr('pickup_date', 'Please choose one of the open weeks.'); good = false; }
    else if (useWeeks()) { /* a listed open week is always a valid pickup day */ }
    else if (!date) { setErr('pickup_date', 'Please choose the date you need your order.'); good = false; }
    else if (date < min) { setErr('pickup_date', isCustomNow() ? 'Custom orders need about ' + noticeText(leadDays()) + '\u2019 notice. Please choose ' + niceDate(min) + ' or later.' : 'Please choose ' + niceDate(min) + ' or later.'); good = false; }
    else if (pickupDay() && new Date(date + 'T12:00:00').getDay() !== ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(pickupDay())) {
      setErr('pickup_date', 'Pickup and delivery are on ' + pickupDay() + 's. Please choose ' + niceDate(nextPickupOnOrAfter(date, pickupDay())) + ' or another ' + pickupDay() + '.'); good = false;
    }
    if (chosenMethod() === 'pickup' && !chosenLocation()) { setErr('location', 'Please choose a pickup spot.'); good = false; }
    setErr('delivery_area', '');
    if (chosenMethod() === 'delivery' && !chosenDeliveryArea()) { setErr('delivery_area', 'Please choose a delivery area.'); good = false; }
    return good;
  }

  /* order_id: SOF-YYMMDD-XXXX, generated in the browser (same format as the app). XXXX avoids look-alike characters. */
  function makeOrderId() {
    var t = new Date();
    var ymdStr = pad(t.getFullYear() % 100) + pad(t.getMonth() + 1) + pad(t.getDate());
    var A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', out = '', buf = new Uint8Array(4);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (var i = 0; i < 4; i++) out += A.charAt(buf[i] % A.length);
    return 'SOF-' + ymdStr + '-' + out;
  }

  function payload(items) {
    return {
      schema_version: 1,
      order_id: makeOrderId(),
      submitted_at: new Date().toISOString(),
      source: CFG.SOURCE || 'sydneyonthefarm.ca',
      customer: { name: val('name'), email: val('email') || null, phone: val('phone') || null },
      pickup: { requested_date: val('pickup_date'), method: chosenMethod(), location: chosenMethod() === 'pickup' ? chosenLocation() : null, delivery_area: chosenMethod() === 'delivery' ? chosenDeliveryArea() : null },
      items: items,
      notes: val('notes') || null,
      allergy_note: val('allergy') || null,
      acknowledgements: { home_kitchen_not_for_resale: document.getElementById('ack').checked }
    };
  }

  function showFail(serverMsg) {
    var msg = document.getElementById('fail-msg');
    var fallback = document.getElementById('fail-fallback');
    if (serverMsg) {
      var s = String(serverMsg).trim();
      if (s && !/[.!?]$/.test(s)) s += '.';
      msg.textContent = s + ' Your items are still here, so you can try again.';
      msg.hidden = false;
      if (fallback) fallback.hidden = true;
    } else {
      msg.textContent = '';
      msg.hidden = true;
      if (fallback) fallback.hidden = false;
    }
    fail.hidden = false;
    fail.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function showOk(orderId, res) {
    var num = document.getElementById('ok-order-num');
    if (num) num.textContent = orderId || '';
    var title = document.getElementById('ok-title'), totLine = document.getElementById('ok-total-line'), pay = document.getElementById('ok-pay-line');
    var wrap = document.getElementById('ok-pay-wrap'), btn = document.getElementById('ok-pay-btn'), em = document.getElementById('ok-email-line');
    var text = '';
    if (res && res.total_text) text = 'The total is ' + res.total_text + '.';
    else if (res && res.total != null) text = 'The total is $' + Number(res.total).toFixed(2) + ' CAD.';
    if (totLine) totLine.textContent = text;
    var link = res && typeof res.payment_link === 'string' && /^https:\/\/[^\s"'<>]+$/.test(res.payment_link) ? res.payment_link : '';
    var confirmed = !!(res && res.confirmed === true), custom = !!(res && res.order_type === 'custom');
    if (wrap) wrap.hidden = true; if (em) em.hidden = true;
    if (confirmed) {
      if (title) title.textContent = 'Thank you \u2014 your order is confirmed!';
      if (pay) pay.textContent = (res.payment_instructions && link) ? res.payment_instructions : 'Sydney will email you payment details.';
      if (link && btn && wrap) { btn.href = link; wrap.hidden = false; if (em) em.hidden = false; }
    } else if (custom) {
      if (title) title.textContent = 'Thank you \u2014 we\u2019ve got your custom order request.';
      if (pay) pay.textContent = 'Sydney reviews every custom order. Your order isn\u2019t confirmed yet. Once she approves it, she will email you the payment link with your total.';
    } else {
      if (title) title.textContent = 'Thank you \u2014 we\u2019ve got your order request.';
      if (pay) pay.textContent = 'Sydney will confirm your order and email you the payment link with your total.';
    }
    ok.hidden = false;
    ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ok.hidden = true; fail.hidden = true;
    var items = collectItems();
    if (!validate(items)) { var first = form.querySelector('.err:not(:empty)'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (document.getElementById('website').value) return; /* honeypot */
    if (ordering && ordering.open === false && !(isCustomNow() && customCfg().anytime && !ordering.paused)) {
      applyOrdering();
      var week = document.getElementById('week-note'); if (week) week.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!CFG.ORDER_ENDPOINT) {            /* no backend yet: friendly note, nothing is sent */
      soon.hidden = false; soon.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    var btn = document.getElementById('submit-btn'); var btnLabel = btn.textContent; btn.disabled = true; btn.textContent = 'Sending…';
    /* Content-Type is text/plain with a JSON string body on purpose: it is a CORS "simple request", so no
       preflight is needed (Google Apps Script web apps cannot answer one). Backends should JSON.parse the body. */
    var headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    Object.keys(CFG.ORDER_HEADERS || {}).forEach(function (k) { headers[k] = CFG.ORDER_HEADERS[k]; });
    var body = payload(items);
    fetch(CFG.ORDER_ENDPOINT, { method: 'POST', headers: headers, body: JSON.stringify(body) })
      .then(function (r) {
        return r.text().then(function (text) {
          var data = {};
          try { if (text) data = JSON.parse(text); } catch (err) { data = {}; }
          if (data.ok === true) return data;
          var msg = data.message || null;
          var err = { fromServer: !!msg, message: msg };
          throw err;
        });
      })
      .then(function (data) {
        var id = data.order_id || body.order_id;
        S.setCart([]);
        form.reset(); dateTouched = false;
        setDateMin(); renderLocations(); syncMethod();
        render();
        showOk(id, data);
        /* Google Analytics: count a successful order. No personal data or order details are sent. */
        try { if (typeof window.gtag === 'function') window.gtag('event', 'order_submitted', { order_source: 'website' }); } catch (e) {}
      })
      .catch(function (err) {
        showFail(err && err.fromServer ? err.message : null);
      })
      .then(function () { btn.disabled = false; refreshSubmit(); });
  });

  form.addEventListener('change', function (e) {
    if (e.target && e.target.name === 'method') syncMethod();
    if (e.target && e.target.name === 'delivery_area') updateTotals();
  });
  var wp = document.getElementById('week-picker');
  if (wp) wp.addEventListener('click', function (e) {
    var b = e.target.closest('[data-week]'); if (!b || b.disabled) return;
    d.value = b.getAttribute('data-week'); dateTouched = true; setErr('pickup_date', '');
    render(true); renderWeeks();
    var on = wp.querySelector('.is-on'); if (on) on.focus();
  });
  document.getElementById('clear-btn').addEventListener('click', function () { S.setCart([]); render(); });

  function applyOrdering() {
    var week = document.getElementById('week-note');
    var btn = document.getElementById('submit-btn');
    if (week && ordering) {
      week.hidden = false;
      week.className = S.orderingBannerClass(ordering);
      week.innerHTML = '<strong>' + S.esc(ordering.message_short) + '</strong> ' + S.esc(ordering.message);
    }
    setDateMin(); refreshSubmit();
  }
  S.loadProducts().then(function (data) {
    products = data.products; products.forEach(function (p) { byId[p.slug] = p; }); ordering = data.ordering || null;
    if (ordering && ordering.delivery) S.liveDelivery = ordering.delivery;
    S.showAnnouncement(data);
    applyOrdering(); renderLocations(); renderDeliveryAreas(); syncMethod(); render();
  }).catch(function () {
    linesEl.innerHTML = '<li class="notice">We couldn\'t load the product list. Please refresh the page, or tell us what you\'d like in the notes box below.</li>';
  });
})();
