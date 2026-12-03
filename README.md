# Sydney on the Farm: website

Static website for **Sydney on the Farm** (Parkland County, Alberta), served by GitHub Pages at **https://sydneyonthefarm.ca**. Plain HTML, CSS and JavaScript, with no build step.

Pages: `index.html` (home), `products.html`, `order.html`, `disclaimer.html` (food info).

## How to update
- Edit files and push to `main`. GitHub Pages republishes in about a minute.
- Menu: `assets/data/products.json` (prices are `null` until Sydney sets them). Once the order system is on, the menu comes from Sydney's Google Sheet and this file is the fallback.
- Settings: `assets/js/config.js`.
- Preview locally: `python3 -m http.server 8080`, then open http://localhost:8080.

## Ordering
`ORDER_ENDPOINT` in `assets/js/config.js` is **empty**, so the order form shows "Online ordering opens soon" and sends nothing. When the order system (Google Apps Script web app, `/exec` URL) is turned on, paste its URL there and push. The request format is in `docs/ORDER_PAYLOAD.md`.

## Related
The customer app, Sydney on the Farm Direct, is in the repo `sydney-on-the-farm-direct` at https://app.sydneyonthefarm.ca.

## Domain
`CNAME` holds `sydneyonthefarm.ca`. Don't delete it. DNS is managed at GoDaddy.
