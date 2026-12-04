/* Products page: renders cards from assets/data/products.json with a category filter. */
(function () {
  var S = window.SOTF, grid = document.getElementById('product-grid'), filters = document.getElementById('filters');
  var data, current = 'all';

  function card(p) {
    var orderable = S.isOrderable(p);
    var canOrder = orderable && !!(window.SOTF_CONFIG && window.SOTF_CONFIG.ORDER_ENDPOINT);
    var media = (p.photo || p.photo_url)
      ? '<div class="card-media">' + S.productPhoto(p) + '</div>'
      : '<div class="card-media placeholder"><img src="assets/img/badge-clean.svg" alt="" width="200" height="200"></div>';
    var opts = '';
    if (orderable && p.options && p.options.length && !S.usesQtyStep(p)) {
      opts = '<label class="lbl small" for="opt-' + S.esc(p.slug) + '">Choose a size</label><select id="opt-' + S.esc(p.slug) + '">' +
        p.options.map(function (o) { return '<option value="' + S.esc(o.id) + '">' + S.esc(o.label) + ' — ' + S.priceText(o.price != null ? o.price : p.price).replace(/<[^>]+>/g, '') + '</option>'; }).join('') + '</select>';
    }
    if (orderable && S.usesQtyStep(p) && p.dozens_per_unit === 1) {
      opts += '<p class="small muted">Sold in half-dozen amounts (6, 12, 18, …)' + (canOrder ? '. Choose the amount on the Order page.' : '.') + '</p>';
    }
    var price;
    if (!orderable) price = '';
    else if (S.packPrices(p)) price = '<p class="price">' + S.packPriceText(p) + '</p>';
    else if (p.options && p.options.length) price = '';
    else price = '<p class="price">' + S.priceText(p.price) + (p.unit && p.price != null ? ' <span class="small muted">per ' + S.esc(String(p.unit).replace(/^per\s+/i, '')) + '</span>' : '') + '</p>';
    var allergens = p.allergens && p.allergens.length
      ? '<p class="allergens"><strong>Allergens:</strong> ' + p.allergens.map(S.esc).join(', ') + '</p>'
      : (orderable ? '<p class="allergens"><strong>Allergens:</strong> Made in a kitchen that handles wheat, milk, eggs, nuts and soy. Ingredient list on request · <a href="disclaimer.html">kitchen notes</a></p>' : '');
    var note = p.note ? '<p class="small">' + (/^\[/.test(p.note) ? '<span class="ph">' + S.esc(p.note) + '</span>' : S.esc(p.note)) + '</p>' : '';
    var action = canOrder
      ? '<div class="card-actions">' + opts + '<p style="margin:10px 0 0"><button type="button" class="btn btn-small" data-add="' + S.esc(p.slug) + '">' + 'Add to order request' + '</button></p><p class="added" role="status" aria-live="polite"></p></div>'
      : (orderable ? (opts ? '<div class="card-actions">' + opts + '</div>' : '') : '<div class="card-actions"><p class="small muted">' + (p.availability === 'seasonal' ? 'Not in season right now. Check back soon.' : 'Not available to order yet. Check back soon.') + '</p></div>');
    return '<article class="card" data-cat="' + S.esc(p.category) + '">' + media +
      '<div class="card-body"><div class="card-meta"><span class="badge ' + (S.availClass[p.availability] || '') + '">' + S.esc(S.availText(p)) + '</span></div>' +
      '<h3 style="font-size:1.25rem;color:var(--red-text)">' + S.esc(p.name) + '</h3><p>' + S.esc(p.description) + '</p>' + price + allergens + note + action + '</div></article>';
  }

  function render() {
    var list = data.products.filter(function (p) { return current === 'all' || p.category === current; });
    grid.innerHTML = list.length ? list.map(card).join('') : '<p class="empty">Nothing here yet. Check back soon.</p>';
    Array.prototype.forEach.call(filters.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-cat') === current));
    });
  }

  function buildFilters() {
    var cats = [{ id: 'all', label: 'All' }].concat(data.categories);
    filters.innerHTML = cats.map(function (c) { return '<button type="button" class="chip" data-cat="' + S.esc(c.id) + '" aria-pressed="false">' + S.esc(c.label) + '</button>'; }).join('');
    filters.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      current = b.getAttribute('data-cat'); render();
      if (history.replaceState) history.replaceState(null, '', current === 'all' ? location.pathname : '#' + current);
    });
  }

  grid.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]'); if (!b) return;
    var slug = b.getAttribute('data-add'), sel = document.getElementById('opt-' + slug);
    var prod = data.products.filter(function (x) { return x.slug === slug; })[0];
    S.addToCart(slug, sel ? sel.value : null, prod ? S.minQty(prod) : 1);
    var msg = b.closest('.card-actions').querySelector('.added');
    if (msg) msg.textContent = 'Added. See "Your order request" below or on the Order page.';
  });

  S.loadProducts().then(function (d) {
    data = d; buildFilters();
    var h = location.hash.replace('#', '');
    if (h && d.categories.some(function (c) { return c.id === h; })) current = h;
    render();
  }).catch(function () {
    grid.innerHTML = '<p class="empty">We couldn\'t load the product list just now. Please refresh.</p>';
  });
})();
