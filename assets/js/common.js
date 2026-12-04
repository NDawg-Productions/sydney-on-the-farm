/* Shared helpers: product loading, cart in localStorage, small DOM utils. No dependencies. */
(function () {
  var CFG = window.SOTF_CONFIG || {};
  var KEY = 'sotf_order_cart_v1';
  var S = (window.SOTF = {});

  S.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* Menu. When ORDER_ENDPOINT is set, the live menu comes from Sydney's Google Sheet (?action=products): prices, availability,
     photos and descriptions she changes there show up here within about 5 minutes. If that fails, the last good copy saved in
     this browser is used, then the bundled assets/data/products.json. */
  var MENU_KEY = 'sotf_menu_cache_v1';
  function good(d) { return d && Array.isArray(d.products) && d.products.length && Array.isArray(d.categories); }
  function bundled() {
    return fetch(CFG.PRODUCTS_URL || 'assets/data/products.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('products.json ' + r.status);
      return r.json();
    });
  }
  S.loadProducts = function () {
    if (!CFG.ORDER_ENDPOINT || CFG.MENU_FROM_ENDPOINT === false) return bundled();
    var url = CFG.ORDER_ENDPOINT + (CFG.ORDER_ENDPOINT.indexOf('?') < 0 ? '?' : '&') + 'action=products';
    var ctl = window.AbortController ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('menu ' + r.status);
      return r.json();
    }).then(function (d) {
      if (!good(d)) throw new Error('bad menu');
      try { localStorage.setItem(MENU_KEY, JSON.stringify(d)); } catch (e) {}
      return d;
    }).catch(function () {
      try { var c = JSON.parse(localStorage.getItem(MENU_KEY)); if (good(c)) return c; } catch (e) {}
      return bundled();
    }).then(function (d) { if (timer) clearTimeout(timer); if (d && d.ordering && d.ordering.delivery) S.liveDelivery = d.ordering.delivery; S.applyFees(); return d; });
  };

  /* A picture from Sydney's Google Drive photo folder that fails to load: try the second address once, then show the badge. */
  document.addEventListener('error', function (e) {
    var im = e.target; if (!im || im.tagName !== 'IMG' || !im.getAttribute('data-drive')) return;
    var alt = im.getAttribute('data-alt-src');
    if (alt) { im.removeAttribute('data-alt-src'); im.src = alt; return; }
    im.removeAttribute('data-drive'); im.src = 'assets/img/badge-clean.svg'; im.style.objectFit = 'contain'; im.style.padding = '12%';
  }, true);

  /* A price of null shows "Pricing coming soon"; never invent a price. */
  S.priceText = function (p) {
    if (p == null || isNaN(p)) return '<span class="price-soon">' + S.esc(CFG.PRICE_PLACEHOLDER || 'Pricing coming soon') + '</span>';
    return '$' + Number(p).toFixed(2);
  };
  /* Regular cookies: $15 per half dozen, $28 per dozen (18 cookies = $43, not 1.5 × $28). */
  S.packPrices = function (p) {
    if (!p || !p.options) return null;
    var half = null, dozen = null;
    p.options.forEach(function (o) {
      var id = String(o.id || '').toLowerCase();
      if ((id === 'half-dozen' || id === '6-pack') && o.price != null) half = o.price;
      if ((id === 'dozen' || id === '12-pack') && o.price != null) dozen = o.price;
    });
    return (half != null && dozen != null) ? { half: half, dozen: dozen } : null;
  };
  S.packLineTotal = function (qtyInDozens, packs) {
    if (!packs) return null;
    var q = Math.round(Number(qtyInDozens) * 2) / 2;
    if (!(q > 0)) return 0;
    var wholes = Math.floor(q + 1e-9);
    var hasHalf = Math.abs(q - wholes - 0.5) < 1e-9;
    if (!hasHalf && Math.abs(q - wholes) > 1e-9) return null;
    return Math.round((wholes * packs.dozen + (hasHalf ? packs.half : 0)) * 100) / 100;
  };
  S.lineTotal = function (p, opt, qty) {
    var packs = S.packPrices(p);
    if (packs && p && p.dozens_per_unit === 1 && !opt) return S.packLineTotal(qty, packs);
    var unit = opt && opt.price != null ? opt.price : (p && p.price != null ? p.price : null);
    if (unit == null) return null;
    return Math.round(unit * qty * 100) / 100;
  };
  S.packPriceText = function (p) {
    var packs = S.packPrices(p);
    if (!packs) return S.priceText(p && p.price);
    return S.priceText(packs.half) + ' per ½ dozen · ' + S.priceText(packs.dozen) + ' per dozen';
  };
  /* Delivery fee and free-delivery amount: live from Sydney's Settings (ordering.delivery) when the menu has them, else config.js, else $10 / $50. */
  function feeTown() { var f = S.liveDelivery && S.liveDelivery.fee_town != null ? Number(S.liveDelivery.fee_town) : Number(CFG.DELIVERY_FEE_TOWN); return f >= 0 ? f : 10; }
  function freeOver() { var f = S.liveDelivery && S.liveDelivery.free_over != null ? Number(S.liveDelivery.free_over) : Number(CFG.FREE_DELIVERY_OVER); return f >= 0 ? f : 50; }
  function money(n) { return '$' + (Math.round(n) === n ? String(n) : n.toFixed(2)); }
  /* Text like "$10, free on orders over $50" in the page (<span data-town-fee>) follows the live numbers too. */
  S.townFeeText = function () { return money(feeTown()) + ', free on orders over ' + money(freeOver()); };
  S.applyFees = function () { Array.prototype.forEach.call(document.querySelectorAll('[data-town-fee]'), function (el) { el.textContent = S.townFeeText(); }); };
  S.deliveryAreas = function () {
    var town = money(feeTown()) + ', free on orders over ' + money(freeOver());
    if (CFG.DELIVERY_AREAS) return CFG.DELIVERY_AREAS.map(function (a) {          /* town fees follow Sydney's Settings */
      return (a.id === 'devon' || a.id === 'spruce-grove') ? { id: a.id, label: String(a.label).split(' (')[0] + ' (' + town + ')' } : a;
    });
    return [
      { id: 'graminia', label: 'Graminia (free)' },
      { id: 'devon', label: 'Devon (' + town + ')' },
      { id: 'spruce-grove', label: 'Spruce Grove (' + town + ')' },
      { id: 'other', label: 'Somewhere else (Sydney will confirm the fee)' }
    ];
  };
  S.deliveryFee = function (method, areaId, subtotal) {
    if (method !== 'delivery') return 0;
    if (areaId === 'graminia') return 0;
    if (areaId === 'other' || !areaId) return null;
    if (areaId !== 'devon' && areaId !== 'spruce-grove') return null;
    var fee = feeTown(), thresh = freeOver();
    if (subtotal != null && subtotal >= thresh) return 0;
    return fee;
  };
  S.orderTotals = function (items, method, areaId) {
    var sub = 0, known = true;
    (items || []).forEach(function (it) {
      if (it.line_total == null) { known = false; return; }
      sub += it.line_total;
    });
    if (!known) return { subtotal: null, delivery_fee: S.deliveryFee(method, areaId, null), total: null, total_known: false, delivery_pending: method === 'delivery' && S.deliveryFee(method, areaId, null) == null };
    sub = Math.round(sub * 100) / 100;
    var fee = S.deliveryFee(method, areaId, sub);
    if (method === 'delivery' && fee == null) return { subtotal: sub, delivery_fee: null, total: null, total_known: false, delivery_pending: true };
    return { subtotal: sub, delivery_fee: fee || 0, total: Math.round((sub + (fee || 0)) * 100) / 100, total_known: true, delivery_pending: false };
  };

  S.picture = function (base, alt, sizes) {
    return '<picture><source type="image/webp" srcset="assets/img/' + base + '.webp">' +
      '<img src="assets/img/' + base + '.jpg" alt="' + S.esc(alt || '') + '" loading="lazy" decoding="async" width="800" height="' + (sizes || 600) + '"></picture>';
  };

  /* Product photo: a picture bundled with the site (p.photo) or one from the Drive photo folder (p.photo_url). */
  S.productPhoto = function (p) {
    if (p.photo_url) {
      return '<img src="' + S.esc(p.photo_url) + '"' + (p.photo_url_alt ? ' data-alt-src="' + S.esc(p.photo_url_alt) + '"' : '') + ' data-drive="1" alt="' + S.esc(p.photo_alt || p.name) +
        '" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="800" height="600">';
    }
    return S.picture(p.photo, p.photo_alt || p.name);
  };

  /* Orderable = Available, or Seasonal and switched on ("in_season" from the Sheet; a menu without the flag counts as on). */
  S.isOrderable = function (p) { return !!p && (p.availability === 'available' || (p.availability === 'seasonal' && p.in_season !== false)); };
  /* Announcement banner set by Sydney in the app (Settings > Banner). Shown once at the top of the page. */
  S.showAnnouncement = function (d) {
    var text = d && (d.announcement || (d.ordering && d.ordering.announcement));
    var main = document.getElementById('main'); if (!text || !main || document.getElementById('announce')) return;
    var el = document.createElement('div'); el.id = 'announce'; el.className = 'announce'; el.setAttribute('role', 'status');
    el.innerHTML = '<span aria-hidden="true">\u2605</span> ' + S.esc(text);
    main.insertBefore(el, main.firstChild);
  };
  /* Limited-time specials: "Pickup Thu Dec 17 or Thu Dec 24", or "Coming Thu Dec 17" before their first week. */
  S.specialText = function (p, ordering) {
    if (!p || !(p.special || p.available_from || p.available_until)) return '';
    var ws = (ordering && ordering.weeks) || [], lab = function (ymd) { var w = ws.filter(function (x) { return x.pickup_date === ymd; })[0]; return w ? w.label : S.niceDay(ymd); };
    if (Array.isArray(p.orderable_weeks) && p.orderable_weeks.length) return 'Limited time · pickup ' + p.orderable_weeks.map(lab).join(' or ');
    if (p.availability === 'coming-soon' && p.available_from) return 'Limited time · coming ' + S.niceDay(p.available_from);
    return '';
  };
  S.niceDay = function (ymd) { var q = String(ymd || '').split('-'); if (q.length !== 3) return ymd || ''; return new Date(+q[0], +q[1] - 1, +q[2]).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' }); };
  S.availLabel = { 'available': 'Available now', 'seasonal': 'Seasonal', 'coming-soon': 'Coming soon' };
  S.availText = function (p) {
    if (p.availability === 'seasonal' && !S.isOrderable(p)) return 'Seasonal · not available right now';
    return S.availLabel[p.availability] || p.availability;
  };
  S.availClass = { 'available': '', 'seasonal': 'badge-seasonal', 'coming-soon': 'badge-soon' };

  /* cart: array of { product_id, option_id|null, quantity } */
  S.getCart = function () {
    try { var c = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(c) ? c : []; } catch (e) { return []; }
  };
  S.setCart = function (c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} S.updatePill(); };
  S.addToCart = function (id, optionId, qty) {
    var c = S.getCart(), found = false;
    optionId = optionId || null; qty = qty || 1;
    c.forEach(function (l) { if (l.product_id === id && (l.option_id || null) === optionId) { l.quantity += qty; found = true; } });
    if (!found) c.push({ product_id: id, option_id: optionId, quantity: qty });
    S.setCart(c);
  };
  S.cartCount = function () { return S.getCart().reduce(function (n, l) { return n + (l.quantity || 0); }, 0); };
  S.updatePill = function () {
    var el = document.getElementById('cart-pill'); if (!el) return;
    if (!CFG.ORDER_ENDPOINT) { el.classList.remove('show'); el.hidden = true; return; }
    var n = S.cartCount();
    el.hidden = false;
    el.textContent = 'Your order request (' + n + ') →';
    el.classList.toggle('show', n > 0);
  };
  document.addEventListener('DOMContentLoaded', S.updatePill);

  S.roundQty = function (n) { return Math.round(Number(n) * 10000) / 10000; };
  S.minQty = function (p) { if (!p) return 1; if (p.min_qty != null && p.min_qty > 0) return p.min_qty; if (p.qty_step != null && p.qty_step > 0) return p.qty_step; return 1; };
  S.qtyStep = function (p) { return (p && p.qty_step != null && p.qty_step > 0) ? p.qty_step : null; };
  S.usesQtyStep = function (p) { return !!S.qtyStep(p); };
  S.lineDozens = function (p, opt, qty) {
    var per = opt && opt.dozens_per_unit != null && opt.dozens_per_unit !== 0 ? opt.dozens_per_unit : (p && p.dozens_per_unit);
    if (per == null || per === 0) return 0;
    return S.roundQty(qty * per);
  };
  S.formatDozens = function (n) { var x = S.roundQty(n); return (Math.round(x * 100) / 100) + ' dozen'; };
  S.qtyLabel = function (q, p) {
    if (p && p.dozens_per_unit === 1) {
      var cookies = S.roundQty(q * 12);
      if (q === 0.5) return '½ dozen (6 cookies)';
      if (q === 1) return '1 dozen (12 cookies)';
      return q + ' dozen (' + cookies + ' cookies)';
    }
    return String(q);
  };
  S.snapQtyDown = function (raw, p) {
    var step = S.qtyStep(p), min = S.minQty(p);
    if (!(raw > 0)) return 0;
    if (!step) { var n = Math.floor(raw); return n >= min ? Math.min(99, n) : 0; }
    if (raw + 1e-9 < min) return 0;
    var k = Math.floor((raw - min + 1e-9) / step);
    return Math.min(99, S.roundQty(min + k * step));
  };
  S.maxQtyForRemaining = function (p, opt, remaining) {
    var per = opt && opt.dozens_per_unit != null && opt.dozens_per_unit !== 0 ? opt.dozens_per_unit : (p && p.dozens_per_unit);
    if (per == null || per === 0 || remaining == null) return 99;
    if (!(remaining > 0)) return 0;
    return S.snapQtyDown(remaining / per, p);
  };
  S.qtyChoices = function (p, opt, remaining) {
    var step = S.qtyStep(p), min = S.minQty(p), max = S.maxQtyForRemaining(p, opt, remaining);
    if (!step) return null;
    var out = [];
    for (var q = min; q <= max + 1e-9; q = S.roundQty(q + step)) out.push(q);
    return out;
  };
  S.orderingBannerClass = function (o) {
    if (!o) return '';
    if (o.paused || !o.in_window) return 'notice';
    if (o.sold_out) return 'notice';
    return 'notice ok';
  };

  /* Hide leftover "coming soon" notes on pages that still keep them as a fallback when the endpoint is empty. */
  /* Pages that don't load the menu themselves (home page) still show Sydney's banner. */
  document.addEventListener('DOMContentLoaded', function () {
    var m = document.getElementById('main');
    if (m && m.hasAttribute('data-announce') && CFG.ORDER_ENDPOINT) S.loadProducts().then(S.showAnnouncement).catch(function () {});
  });
  if (CFG.ORDER_ENDPOINT) {
    document.querySelectorAll('[data-soon-only]').forEach(function (el) { el.hidden = true; });
    document.querySelectorAll('[data-live-only]').forEach(function (el) { el.hidden = false; });
  }

})();
