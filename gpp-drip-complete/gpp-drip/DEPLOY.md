# GPP Drip Stores — Deploy guide

Folders: `supabase/` (database), `site/` (shop), `admin/` (owner dashboard). No build step.

## 1. Database
Follow `supabase/README.md` first (schema, owner user, keys).

## 2. Fill in both config files
`site/js/config.js`:
```js
export const config = { supabaseUrl: "https://xxxx.supabase.co", supabaseAnonKey: "eyJ..." };
```
`admin/js/config.js` (same two values plus `shopUrl: "https://gpp-shop.pages.dev"`).
Use the legacy anon key. Never the `service_role` key.

## 3. Test locally
ES modules need a web server (double-clicking index.html will not work). With Node installed:
```bash
cd site  && npx serve . -l 3001
cd admin && npx serve . -l 3000
```
Python alternative: `python3 -m http.server 3001` inside each folder.

## 4. Cloudflare Pages (twice)
Workers & Pages -> Create -> Pages -> **Upload assets**.
- Project `gpp-shop`: upload the *contents* of `site/` (index.html at the root).
- Project `gpp-admin`: upload the *contents* of `admin/`.
Names must be unique on pages.dev; if taken, pick another and use it below.

## 5. Supabase auth URLs
Authentication -> URL Configuration: Site URL `https://gpp-shop.pages.dev`; Redirect URLs `https://gpp-shop.pages.dev/**` and `https://gpp-admin.pages.dev/**`.

## 6. Set admin shopUrl and re-upload admin
Set `shopUrl` in `admin/js/config.js` to your shop URL, then redeploy `gpp-admin`.

## 7. Test production
1. Shop: browse, add to bag, checkout via WhatsApp (an order row appears in Supabase).
2. Admin: sign in, hear the beep, open order, change status, "Open in WhatsApp".
3. Admin: add product with photos, price 300 -> appears on shop within a second.
4. Admin -> Settings -> Announcement on -> banner appears live on shop.
5. Team: add a staff member (they sign up on the shop Account page first), they sign out/in, and see no Settings/Team/Activity/Delete.

## Final checklist
- [ ] Both URLs load, no console errors
- [ ] Order from shop reaches admin live
- [ ] Product edits show live on shop
- [ ] Staff has limited UI
- [ ] Photos upload and display
- [ ] Lighthouse mobile >= 80 on shop home
- [ ] No `service_role` key anywhere

## Known limits
- Guest order tracking works only on the phone that placed the order (RLS blocks anonymous lookups by ref). Signed-in customers get live status.
- Cart is stored on the device; there is no DB cart table (none in the schema).
- Soft-deleted products are invisible to anonymous realtime, so the shop re-syncs every 60 s and when the tab regains focus.
- The new-order alert is a generated two-tone beep (Web Audio), not an mp3. Browsers play it only after the first tap on the dashboard.
- Search/filtering runs in the browser over all published products (fine up to a few thousand).
- Staff cannot delete storage files (policy is owner-only), so staff photo removals only detach the image.
