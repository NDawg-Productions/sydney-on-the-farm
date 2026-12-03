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
    }).then(function (d) { if (timer) clearTimeout(timer); return d; });
  };

  /* A picture from Sydney's Google Drive photo folder that fails to load: try the second address once, then show the badge. */
  document.addEventListener('error', function (e) {
    var im = e.target; if (!im || im.tagName !== 'IMG' || !im.getAttribute('data-drive')) return;
    var alt = im.getAttribute('data-alt-src');
    if (alt) { im.removeAttribute('data-alt-src'); im.src = alt; return; }
    im.removeAttribute('data-drive'); im.src = 'assets/img/badge-clean.svg'; im.style.objectFit = 'contain'; im.style.padding = '12%';
  }, true);

  /* A price of null shows the placeholder; never invent a price. */
  S.priceText = function (p) {
    if (p == null || isNaN(p)) return '<span class="ph">' + S.esc(CFG.PRICE_PLACEHOLDER || '[price TBD]') + '</span>';
    return '$' + Number(p).toFixed(2);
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

  S.availLabel = { 'available': 'Available now', 'seasonal': 'Seasonal', 'coming-soon': 'Coming soon' };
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
    var n = S.cartCount();
    el.textContent = 'Your order request (' + n + ') →';
    el.classList.toggle('show', n > 0);
  };
  document.addEventListener('DOMContentLoaded', S.updatePill);
})();
