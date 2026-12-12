# Sydney on the Farm Direct: customer ordering app (PWA)

Installable web app for **Sydney on the Farm** (Parkland County, Alberta), served at **https://www.sydneyonthefarm.ca/app/** on the main website (GitHub Pages, repo `sydney-on-the-farm`). Home-screen name: "Farm Direct". Plain HTML, CSS and JavaScript, with no build step.

These files are published under the `/app/` folder of the main site so they share that site's working HTTPS certificate. Preview them from the site root (so `/app/` paths resolve), not from this folder as the document root.

## How to update
- Edit files in this folder, copy them into the main site repo under `app/`, and push to `main`. GitHub Pages republishes in about a minute.
- **After changing any file other than `js/config.js` and `data/products.json`, bump `VERSION` in `sw.js`** so installed apps pick up the change.
- Settings: `js/config.js`. Menu: `data/products.json` (same schema as the main site's file).
- Preview locally from the assembled site root: `python3 -m http.server 8080`, then open http://localhost:8080/app/.

The manifest `start_url` and `scope`, and the service worker registration, are set to `/app/`. The main site does not register a service worker. If one is added later, it must not use the root scope `/`, or it will take over `/app/`.

## Ordering
`ENDPOINT` in `js/config.js` is **empty**, so the app shows "Online ordering coming soon" and sends nothing. Customers can still browse the menu. To request cookies in the meantime they can email orders@sydneyonthefarm.ca or message Instagram or Facebook. When the order system (Google Apps Script web app, `/exec` URL) is turned on, paste its URL into `ENDPOINT` (and into the main site's `ORDER_ENDPOINT`) and push. The request format is in `ORDER_PAYLOAD.md`.

To test checkout without a backend, set `DEMO: true` in `js/config.js` (don't leave this on for the live site) or open the app with `?demo=1`. In demo mode, orders stay on the device and a banner says they aren't sent.

## Related
The main website is in the same repo at https://www.sydneyonthefarm.ca.
