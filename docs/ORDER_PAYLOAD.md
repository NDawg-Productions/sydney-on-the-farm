# Order payload and product data contract (v1)

Shared by the website (`order.html`) and the Sydney on the Farm Direct app. Keep these shapes stable. If something must change, bump `schema_version` and add fields rather than renaming them.

## 1. Product data: `assets/data/products.json`

```jsonc
{
  "schema_version": 1,
  "currency": "CAD",
  "categories": [ { "id": "baking", "label": "Baking" } /* baking | preserves | eggs | crafts */ ],
  "products": [
    {
      "slug": "hockey-pops",            // unique, stable id. Used as product_id in orders.
      "name": "Hockey Pops",
      "description": "Plain-words description.",
      "photo": "pops-rows",             // base name of assets/img/<photo>.webp + .jpg, or null (shows the badge placeholder)
      "photo_alt": "Alt text",          // optional
      "category": "baking",             // one of categories[].id
      "price": null,                    // number (CAD) or null. null shows "Pricing coming soon". NEVER guess a price.
      "availability": "available",      // "available" | "seasonal" | "coming-soon" (coming-soon is not orderable)
      "options": [                      // optional sizes/variants. [] = just a quantity.
        { "id": "6-pack", "label": "6-pack", "price": null }   // option price falls back to product price when null
      ],
      "unit": "dozen",                  // optional text shown next to the price when there are no options
      "allergens": null,                // null = the kitchen-wide allergen sentence is shown, otherwise array of strings
      "note": null,                     // optional internal/placeholder note shown highlighted until resolved
      "in_season": false,               // optional; a "seasonal" product is orderable only while this is true (missing = treated as true by the clients)
      "dozens_per_unit": 1,             // optional; 1 = one quantity is a dozen toward the weekly cap. blank/0 = does not count
      "min_qty": 0.5,                   // optional; smallest quantity (cookies by the dozen: 0.5)
      "qty_step": 0.5                   // optional; only these steps are allowed (cookies: 0.5, 1, 1.5, 2 … dozen)
    }
  ]
}
```

Rules: do not remove or rename a `slug` once orders exist. A product with `availability: "coming-soon"` is shown but cannot be ordered. `price` and `options[].price` are numbers in CAD or `null`.

## 2. Order request payload

HTTP `POST` to the configured endpoint (`ORDER_ENDPOINT` in `assets/js/config.js`; empty by default, in which case nothing is sent, the form is hidden, and the page shows "Online ordering coming soon" note).

Headers: `Content-Type: text/plain;charset=utf-8`. The body is the JSON document below, serialised as a **string**. This is deliberate: `text/plain` keeps the request a CORS "simple request", so the browser sends no preflight (`OPTIONS`) request. Google Apps Script web apps cannot answer a preflight, so `application/json` would fail. Backends must `JSON.parse` the raw body (in Apps Script: `JSON.parse(e.postData.contents)`). Avoid adding custom headers (`ORDER_HEADERS` in `config.js` should stay empty for Apps Script) because they force a preflight.

```json
{
  "schema_version": 1,
  "order_id": "SOF-261212-K7QH",
  "submitted_at": "2026-12-03T19:30:00.000Z",
  "source": "sydneyonthefarm.ca",
  "customer": {
    "name": "Pat Example",
    "email": "pat@example.com",
    "phone": null
  },
  "pickup": {
    "requested_date": "2026-12-10",
    "method": "pickup",
    "location": "spruce-grove"
  },
  "items": [
    {
      "product_id": "chocolate-chip",
      "name": "Chocolate Chip cookies",
      "option_id": null,
      "option_label": null,
      "quantity": 0.5  /* or 1, 1.5, 2 … when qty_step is set */,
      "unit_price": null
    },
    {
      "product_id": "double-chocolate-chip",
      "name": "Double Chocolate Chip cookies",
      "option_id": null,
      "option_label": null,
      "quantity": 1,
      "unit_price": null
    }
  ],
  "notes": "Optional free text (custom/themed requests, questions).",
  "allergy_note": "Optional free text.",
  "acknowledgements": { "home_kitchen_not_for_resale": true }
}
```

Field notes
- `order_id`: `SOF-YYMMDD-XXXX`, generated client-side (same format as the app). `YYMMDD` is the customer's local date when submitting; `XXXX` is four random characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O/1/I/L). Collisions are unlikely but possible, so the backend should treat `order_id` as the idempotency key (ignore or flag duplicates).
- `source`: `"sydneyonthefarm.ca"` for the website; the app should send e.g. `"www.sydneyonthefarm.ca/app"`.
- `submitted_at`: ISO 8601, UTC (client clock). The backend should add its own received-at time and an order id.
- `customer.email`: required (status emails go here). Strings are trimmed; empty becomes `null`.
- `customer.phone`: optional. Strings are trimmed; empty becomes `null`.
- `pickup.requested_date`: `YYYY-MM-DD`, today + `MIN_LEAD_DAYS` (now 0: no separate notice rule) or later, and it must fall on the Settings `PICKUP_DAY` (Thursday). A request, not a promise.
- `pickup.method`: `"pickup"` or `"delivery"` (the backend also still accepts `"either"`). Pickup is free. Delivery is for regular customers only (Devon, Spruce Grove, the road between, or Graminia).
- `pickup.location`: required when `method` is `"pickup"`: `"spruce-grove"` (Tri Leisure Centre, 1 to 2 pm) or `"devon"` (ice rink, 3:30 to 4:30 pm); `null` for delivery. The menu answer's `ordering.pickup_locations` lists the spots.
- `items[]`: only lines with a quantity on the product's Min qty / Qty step grid (cookies: 0.5, 1, 1.5, … dozen; otherwise a whole number 1–99). `product_id` = product `slug`. `name`, `option_label` and `unit_price` are snapshots at request time; trust `product_id`/`option_id` and re-price on the server. `unit_price` is `null` until prices are set.
- `notes`, `allergy_note`: strings or `null`.
- `acknowledgements.home_kitchen_not_for_resale`: `true` if the customer ticked the box ("made in a home kitchen not subject to inspection, not for resale").
- The honeypot field (`website`) is never sent; spam submissions are dropped in the browser.

Responses: the form reads the JSON body and treats the order as successful only when `ok === true`. Success looks like `{"ok": true, "order_id": "SOF-…", "status": "Accepted / in progress", "order_type": "regular", "confirmed": true, "total_text": "$43.00 CAD", "payment_link": "https://square.link/…", "payment_instructions": "…"}` for an order of 3 dozen or fewer (confirmed right away; the page shows the total, order number and a **Pay with Square** button), or `"status": "Custom - pending review", "order_type": "custom", "confirmed": false` (no payment link) for a custom order over 3 dozen, which Sydney always approves first. Older backends return `"status": "Pending review"` and no extra fields, which the clients still handle. Either way the thank-you message shows the order number and how to check status later in the Direct app, then the cart is cleared. Custom orders need `pickup.requested_date` at least `ordering.custom_orders.min_lead_days` (14) days out; the menu response `ordering.custom_orders` carries the threshold and the rules. A refusal (Apps Script still answers HTTP 200) looks like `{"ok": false, "error": "lead_time", "message": "…"}`; the form shows `message` and keeps the cart. A network error or a non-JSON / missing-`ok` response also keeps the cart and shows a generic "didn't go through" note. No payment is taken in this flow; payment method is `[to be confirmed]`.

## 3. Backend options (not chosen yet)
- Google Apps Script web app (current plan): deploy as a web app, put its `/exec` URL in `ORDER_ENDPOINT`, `JSON.parse(e.postData.contents)`, return JSON `{ok:true, order_id, status}` or `{ok:false, error, message}` (HTTP 200 in both cases). No custom headers.
- Formspree (+ Airtable): point `ORDER_ENDPOINT` at the Formspree URL; map `items` in an automation (check it accepts a text/plain JSON body).
- Supabase: Edge Function or REST insert into an `orders` table (store the payload as `jsonb` plus indexed columns); its public anon key would need `ORDER_HEADERS` (this forces a preflight, so Supabase must handle CORS).
- Square Online / Shopify Starter: use their hosted checkout instead of this form, or a small webhook that creates a draft order from this payload.

## 4. Cart (browser only)
`localStorage["sotf_order_cart_v1"]` = `[ { "product_id": "slug", "option_id": "6-pack" | null, "quantity": 0.5  /* or 1, 1.5, 2 … when qty_step is set */ } ]`. The Products page adds to it, the Order page reads it.


## Menu from the Sheet: `GET {ENDPOINT}?action=products`

When `ENDPOINT` is set, the menu (prices, availability, photos, descriptions, allergens, sort order, "baking this week") is read from the Products tabs of Sydney's Google Sheet. The response has the same shape as `products.json` (`schema_version`, `currency`, `categories`, `products`), cached on the server for about 5 minutes. Additive fields: `generated_at`, `this_week_note`, and per product `featured` (boolean) and, when the picture comes from Sydney's Drive photo folder, `photo_url` / `photo_thumb_url` (a Google thumbnail address) plus `photo_url_alt` / `photo_thumb_url_alt` (a second address to try if the first fails). `photo` is still the bundled picture name (or null). Hidden products are not sent. Sizes Sydney has turned off are left out.
If the call fails, the client falls back to the last good copy saved on the device, then to the bundled `products.json`. The server **ignores** `unit_price` in orders and prices every line from the Sheet; it also refuses items that are Hidden, Coming soon, unknown, or whose size is turned off (`error: "unavailable_item"`).
