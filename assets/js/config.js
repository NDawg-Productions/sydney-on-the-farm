/* Site settings. Edit this file only.
 *
 * ORDER_ENDPOINT: the URL that receives order requests (POST, Content-Type text/plain, body = JSON string; see ORDER_PAYLOAD.md).
 * Leave it empty ('') until a backend is chosen. While it is empty the order form shows a friendly
 * "ordering opens soon" note and does NOT submit anything.
 * Examples once chosen: a Formspree endpoint, a Supabase Edge Function URL, a Zapier/Make webhook.
 */
window.SOTF_CONFIG = {
  ORDER_ENDPOINT: '',
  // true = when ORDER_ENDPOINT is set, load the menu (prices, photos, availability) from Sydney's Google Sheet.
  // The bundled products.json below is the fallback if the Sheet can't be reached.
  MENU_FROM_ENDPOINT: true,
  // Optional extra HTTP headers. Leave EMPTY for Apps Script: any custom header forces a CORS preflight, which it can't answer.
  ORDER_HEADERS: {},
  // Where product data lives (relative path keeps GitHub Pages sub-paths working).
  PRODUCTS_URL: 'assets/data/products.json',
  PRICE_PLACEHOLDER: '[price TBD]',
  SOURCE: 'sydneyonthefarm.ca',

  // Earliest "needed by" date = today + this many days (same as the app).
  MIN_LEAD_DAYS: 3
};
var ORDER_ENDPOINT = window.SOTF_CONFIG.ORDER_ENDPOINT; /* convenience alias */
