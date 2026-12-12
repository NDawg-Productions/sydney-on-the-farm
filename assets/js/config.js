/* Site settings. Edit this file only.
 *
 * ORDER_ENDPOINT: the URL that receives order requests (POST, Content-Type text/plain, body = JSON string; see ORDER_PAYLOAD.md).
 * Leave it empty ('') until a backend is chosen. While it is empty the order form shows a friendly
 * "Online ordering coming soon" note, hides the form, and does NOT submit anything.
 * Examples once chosen: a Formspree endpoint, a Supabase Edge Function URL, a Zapier/Make webhook.
 */
window.SOTF_CONFIG = {
  ORDER_ENDPOINT: 'https://script.google.com/macros/s/AKfycbweBmyl4vydmlmGHfbzm4Ky9rUS5EpZvzoVZ-cvX0xCk2qRLjzYHw6FXiofTh55xmkt/exec',
  // true = when ORDER_ENDPOINT is set, load the menu (prices, photos, availability) from Sydney's Google Sheet.
  // The bundled products.json below is the fallback if the Sheet can't be reached.
  MENU_FROM_ENDPOINT: true,
  // Optional extra HTTP headers. Leave EMPTY for Apps Script: any custom header forces a CORS preflight, which it can't answer.
  ORDER_HEADERS: {},
  // Where product data lives (relative path keeps GitHub Pages sub-paths working).
  PRODUCTS_URL: 'assets/data/products.json',
  // Shown wherever a price is blank. Never invent a price. Regular cookies are priced in products.json.
  PRICE_PLACEHOLDER: 'Pricing coming soon',
  SOURCE: 'sydneyonthefarm.ca',

  // Earliest "needed by" date = today + this many days (same as the app). 0: the Friday to Tuesday order window and the
  // Thursday pickup day already set the timing, so there is no separate "days' notice" rule.
  MIN_LEAD_DAYS: 0,

  // Contact + social. Order questions go to orders@sydneyonthefarm.ca. General contact (footers, home, products, food info) is hi@sydneyonthefarm.ca.
  CONTACT_EMAIL: 'orders@sydneyonthefarm.ca',

  // Pickup spots (Thursdays, free). The live Sheet sends the same list in its menu answer; this copy is the fallback.
  PICKUP_DAY: 'Thursday',
  PICKUP_LOCATIONS: [
    { id: 'spruce-grove', label: 'Spruce Grove: Tri Leisure Centre', times: '1 to 2 pm' },
    { id: 'devon', label: 'Devon: ice rink', times: '3:30 to 4:30 pm' }
  ],
  DELIVERY_FEE_TOWN: 10,
  FREE_DELIVERY_OVER: 50,
  DELIVERY_AREAS: [
    { id: 'graminia', label: 'Graminia (free)' },
    { id: 'devon', label: 'Devon ($10, free on orders over $50)' },
    { id: 'spruce-grove', label: 'Spruce Grove ($10, free on orders over $50)' },
    { id: 'other', label: 'Somewhere else (Sydney will confirm the fee)' }
  ]
};
var ORDER_ENDPOINT = window.SOTF_CONFIG.ORDER_ENDPOINT; /* convenience alias */
