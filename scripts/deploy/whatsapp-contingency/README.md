# Contingencia WhatsApp · Sahten (23 dic 2026 – 15 ene 2027)

This is a **manual, reversible Pages patch**, not a change to the normal checkout or app database.

Pinned source:
- Production Pages project: `sahten-menu`, deployment `ca20d177-546e-48eb-bc33-77558b2b08d9` (19 Dec).
- GitHub Actions run `50504623823`, artifact `17317005082` (`sahten-online-guarded-promo-checkout`), SHA-256 `2e835ad347a937be78edc5d6a52c84a4bd32125b6736e3062ae4cbd8dd71023b`.
- Verify production still has the same canonical deployment and its index, order page and menu bytes equal the artifact before uploading. No deploy if the source changed.

## Prepare
```sh
python3 scripts/deploy/whatsapp-contingency/build.py canonical.zip staged
node scripts/deploy/whatsapp-contingency/test.mjs staged
```
The input ZIP contains exactly 70 original files. A new destination is mandatory. Output preserves every file, menu.json and _redirects byte-for-byte. The fourteen HTML pages are updated only to disable their temporary live-hours requests and use placeholders for unavailable public Storage images; the homepage and order page also gain the contingency UI. A separate home runtime is added. Original home.js, routing, CSS files, pricing and product data are unchanged. Product SKU images are not substituted; the already-published editorial reel poster appears in the home hero only. Optional map JSON may be supplied for verified exact mirrored images; map values must identify files below `preview/contingencia/fotos/` alongside build.py.

The UI has no Mercado Pago option and does not submit to Supabase. A customer chooses products, delivery/pickup, name and phone, address details, cash/transfer, amount tendered and notes. Clicking the button opens the official WhatsApp link; **customer must send and business confirms**. The message uses the published list prices and distinguishes subtotal, estimated pickup total and unknown delivery/benefits. It deliberately does not issue a confirmed order ID, take payment, collect unnecessary data or clear the cart.

The temporarily unavailable Kibbe Pequeño is suppressed in the customer UI only until 24 Dec 00:00 Buenos Aires; it is not removed from the persistent catalog. The date notice expires after 15 Jan inclusive (16 Jan 03:00 UTC). **This does not automatically re-enable online orders.**

## Deployment (requires approval)
1. Read canonical deployment again. Abort if not the pinned original. Test the exact staging directory via / and /pedir/ in desktop/mobile, and optional branch preview. Do not place a real order.
2. Upload missing Pages assets only; manifest keys begin with /, hash = BLAKE3(base64(bytes)+extension without dot), first 32 hex chars. _redirects is a separate form part. Confirm check-missing only lists changed files (15 absent, 55 already present at initial review).
3. Publish only with owner's approval; verify the returned deployment is now canonical, all known paths and redirect responses, current catalog count and prices, cart buttons, no Supabase requests or Mercado Pago. Save the *new* deployment ID for rollback guard.
4. On 15 Jan check Supabase normal REST/Edge Functions health read-only. Restore original canonical deployment **only if current canonical still equals the specific contingency deployment**; otherwise stop and rebase/revert only the patch or ask the user. If backend is still restricted, retain safe manual mode (notice date no longer promises the expired end), report blocker. Do not overwrite later website changes.

Notes: WhatsApp requests do not automatically become records in Sahten. Record them manually in the app/local business workflow and reconcile exactly once as the service returns. No normal payment or order endpoint is exercised in this patch.
