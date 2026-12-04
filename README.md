# Sydney on the Farm: website

Static website for **Sydney on the Farm** (Parkland County, Alberta), served by GitHub Pages at **https://www.sydneyonthefarm.ca**. Plain HTML, CSS and JavaScript, with no build step.

Pages: `index.html` (home), `products.html`, `order.html`, `disclaimer.html` (food info). The customer app, Sydney on the Farm Direct, lives at **https://www.sydneyonthefarm.ca/app/** (the `app/` folder in this repo).

## How to update
- Edit files and push to `main`. GitHub Pages republishes in about a minute.
- Menu: `assets/data/products.json` is the fallback. The live menu (prices, availability) comes from Sydney's Google Sheet.
- Settings: `assets/js/config.js`.
- Preview locally: `python3 -m http.server 8080`, then open http://localhost:8080 and http://localhost:8080/app/.

## Ordering
`ORDER_ENDPOINT` in `assets/js/config.js` and `ENDPOINT` in `app/js/config.js` point at the Google Apps Script web app (`/exec` URL). Regular cookies are $15 per half dozen and $28 per dozen. Orders of 3 dozen cookies or fewer are confirmed right away: the confirmation screen and email show the total, order number and the Square payment link (the link comes from the backend's Settings, it is not hard-coded here). Orders over 3 dozen are Custom Orders (about 2 weeks' notice): Sydney always reviews them, and the payment link is emailed once she approves. The menu has Available now (default) and Coming soon filters. The request format is in `docs/ORDER_PAYLOAD.md`.

## The Direct app
The PWA is scoped to `/app/` (`manifest.webmanifest` `start_url`/`scope`, and the service worker at `/app/sw.js`). This site does not register a service worker at the root. If one is added later, do not give it scope `/`, or it will take over the app.

## Domain
`CNAME` holds `sydneyonthefarm.ca`. Don't delete it. DNS is managed at GoDaddy.
