/* Order request form. Builds a clean JSON payload (see ORDER_PAYLOAD.md) and POSTs it to
   window.SOTF_CONFIG.ORDER_ENDPOINT. If the endpoint is empty it shows an "ordering opens soon" note and sends nothing. */
(function () {
  var S = window.SOTF, CFG = window.SOTF_CONFIG || {};
  var form = document.getElementById('order-form'), linesEl = document.getElementById('order-lines');
  var soon = document.getElementById('soon-note'), ok = document.getElementById('ok-note'), fail = document.getElementById('fail-note');
  var products = [], byId = {};
  var LEAD = Number(CFG.MIN_LEAD_DAYS); if (!(LEAD >= 0)) LEAD = 3;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function minNeededBy() { var t = new Date(); t.setDate(t.getDate() + LEAD); return ymd(t); }
  function niceDate(iso) {
    var p = (iso || '').split('-');
    if (p.length !== 3) return iso;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return d.toLocaleDateString('en-CA', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  }

  /* needed-by date: today + MIN_LEAD_DAYS (default 3), same as the app */
  var d = document.getElementById('pickup_date');
  function setDateMin() {
    var min = minNeededBy();
    d.min = min;
    var leadEl = document.getElementById('lead-days'); if (leadEl) leadEl.textContent = String(LEAD);
    var early = document.getElementById('earliest-date'); if (early) early.textContent = niceDate(min);
  }
  setDateMin();

  if (!CFG.ORDER_ENDPOINT) soon.hidden = false;

  function lineHtml(p, cartLine) {
    var qty = cartLine ? cartLine.quantity : 0;
    var opt = '';
    if (p.options && p.options.length) {
      opt = '<select aria-label="Size for ' + S.esc(p.name) + '" data-opt="' + S.esc(p.slug) + '">' +
        p.options.map(function (o) { return '<option value="' + S.esc(o.id) + '"' + (cartLine && cartLine.option_id === o.id ? ' selected' : '') + '>' + S.esc(o.label) + '</option>'; }).join('') + '</select>';
    }
    var seas = p.availability === 'seasonal' ? ' <span class="badge badge-seasonal">Seasonal</span>' : '';
    var price = (p.options && p.options.length) ? S.priceText(p.options[0].price != null ? p.options[0].price : p.price) : S.priceText(p.price);
    return '<li class="order-line"><div><div class="nm">' + S.esc(p.name) + seas + '</div><div class="sub">' + price + '</div></div>' +
      '<div class="ctrls">' + opt + '<label class="small" style="margin:0" for="q-' + S.esc(p.slug) + '">Qty</label>' +
      '<input type="number" min="0" max="99" step="1" inputmode="numeric" id="q-' + S.esc(p.slug) + '" data-q="' + S.esc(p.slug) + '" value="' + qty + '"></div></li>';
  }

  function render() {
    var cart = S.getCart();
    var orderable = products.filter(function (p) { return p.availability !== 'coming-soon'; });
    linesEl.innerHTML = orderable.map(function (p) {
      var cl = cart.filter(function (l) { return l.product_id === p.slug; })[0];
      return lineHtml(p, cl);
    }).join('');
  }

  function collectItems() {
    var items = [];
    Array.prototype.forEach.call(linesEl.querySelectorAll('[data-q]'), function (inp) {
      var q = parseInt(inp.value, 10); if (!q || q < 1) return;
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
    var date = val('pickup_date'), min = minNeededBy();
    if (!date) { setErr('pickup_date', 'Please choose the date you need your order.'); good = false; }
    else if (date < min) { setErr('pickup_date', 'Please choose ' + niceDate(min) + ' or later (' + LEAD + ' days\' notice).'); good = false; }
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
      pickup: { requested_date: val('pickup_date'), method: chosenMethod() },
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

  function showOk(orderId) {
    var num = document.getElementById('ok-order-num');
    if (num) num.textContent = orderId || '';
    ok.hidden = false;
    ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ok.hidden = true; fail.hidden = true;
    var items = collectItems();
    if (!validate(items)) { var first = form.querySelector('.err:not(:empty)'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (document.getElementById('website').value) return; /* honeypot */
    if (!CFG.ORDER_ENDPOINT) {            /* no backend yet: friendly note, nothing is sent */
      soon.hidden = false; soon.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    var btn = document.getElementById('submit-btn'); btn.disabled = true; btn.textContent = 'Sending…';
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
        form.reset();
        setDateMin();
        render();
        showOk(id);
      })
      .catch(function (err) {
        showFail(err && err.fromServer ? err.message : null);
      })
      .then(function () { btn.disabled = false; btn.textContent = 'Send my order request'; });
  });

  document.getElementById('clear-btn').addEventListener('click', function () { S.setCart([]); render(); });

  S.loadProducts().then(function (data) {
    products = data.products; products.forEach(function (p) { byId[p.slug] = p; }); render();
  }).catch(function () {
    linesEl.innerHTML = '<li class="notice">We couldn\'t load the product list. Please refresh the page, or tell us what you\'d like in the notes box below.</li>';
  });
})();
