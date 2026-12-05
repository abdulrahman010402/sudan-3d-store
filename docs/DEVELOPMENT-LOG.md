# متجر السودان 3D (Sudan 3D Store)

Modular Monolith: Next.js 15 + TypeScript + Tailwind, Prisma + PostgreSQL 16, Redis, npm workspaces.
Source of truth: the engineering document (SRS, ERD, API contracts, roadmap). This repo includes the foundation, commerce flows, and all seven Phase 3 implementation steps. It is a development build, not a production launch.

## Run it

Needs Node 20+, Docker (for Postgres and Redis).

```bash
cp .env.example .env        # already present after setup, edit values if needed
npm run setup               # install, start Postgres+Redis, generate client, migrate, seed
npm run dev                 # http://localhost:3000
```

Check: `curl localhost:3000/api/v1/health` returns `{"ok":true,"db":true,"redis":true}`.
Tests: `npm test`. Types: `npm run typecheck`. Reset DB: `npm run db:reset && npm run db:seed`.
No Docker? Point `DATABASE_URL` and `REDIS_URL` in `.env` at any Postgres 16 / Redis 7 (Upstash works).

Seed owner login (dev only): phone and password come from `SEED_OWNER_PHONE` / `SEED_OWNER_PASSWORD` in `.env`. Change them.

## What exists

| Area | Where |
| --- | --- |
| DB schema (all ERD entities + `audit_logs`, `variant_phone_models`) | `packages/database/prisma/schema.prisma` |
| Migration incl. CHECK constraints, GIN index, replay-fraud unique index, append-only audit trigger | `packages/database/prisma/migrations/*/migration.sql` |
| Seed: owner, default vendor, categories, 30 shipping zones, 12 phone brands / 64 models | `packages/database/seed/` |
| RBAC (roles and permissions per FR-07.1, vendor role off by default) | `packages/core/src/modules/iam/` |
| Shipping policy (COD only in Zone A, server-side) | `packages/core/src/modules/shipping/policy.ts` |
| Inventory soft lock (atomic DB update + Redis TTL 30 min + expiry index) | `packages/core/src/modules/inventory/` |
| Sudan phone validator, shared constants | `packages/shared/` |
| API: `GET /api/v1/health`, `GET /api/v1/devices/models`, `GET /api/v1/shipping/zones`, `POST /api/v1/shipping/quote` | `apps/web/app/api/v1/` |
| RTL Arabic shell | `apps/web/app/layout.tsx` |
| Tests (21): shipping policy, RBAC, phone validator, inventory concurrency | `tests/` |

## Phase 1 step 2 additions

- Catalog: `GET /api/v1/products` (category incl. children, phoneModelId, size, sort, compatibleOnly, q), `GET /api/v1/products/:slug`, `GET /api/v1/storefront/home`. Seeded demo products (hoodie, t-shirt, 2 cases, screen protector, charger, earbuds; placeholder SDG prices). Skip with `SEED_DEMO=false`.
- Device bar ("جهازك الذكي"): `components/checkout/DeviceBar.tsx`, choice kept in localStorage. Green "متوافق مع جهازك" badge, "show compatible only" toggle (generic accessories stay visible), and the add-to-cart button is blocked on cases/protectors/chargers until a compatible model is chosen. Pages: `/phone-accessories`, `/products/[slug]`.
- Guest cart: browser keeps only variant ids + qty. `POST /api/v1/cart/price` re-prices on the server, ignores client prices, and returns per-line errors (model required, incompatible, out of stock). Page: `/cart`.
- Staff login: `POST /api/v1/auth/login|logout`, `GET /api/v1/auth/me`. Sessions are DB rows (SHA-256 of an httpOnly cookie token, 7 days). 5 failed logins per phone or IP per 15 min are throttled through Redis (if Redis is down, login still works but is not throttled). Login attempts are audit-logged.
- Admin shell: `/dashboard/login`, `/dashboard` (menu filtered by role), products and staff lists, placeholders for orders and payments. Every page checks its permission. Example guarded API: `GET /api/v1/admin/products` (401 / 403 / 200).
- Dev staff accounts (same password as owner): +249900000001 verifier, +249900000002 dispatcher, +249900000003 content manager. Skip with `SEED_DEV_STAFF=false`. Do not seed these in production.
- Live check: with the app running and DB seeded, `BASE=http://localhost:3000 bash scripts/smoke.sh` (24 checks).

## Phase 1 step 3 additions

- Admin API (all audit-logged, permission checked): `POST/GET /api/v1/admin/products`, `GET/PATCH /api/v1/admin/products/:id`, `POST /api/v1/admin/products/:id/variants`, `PATCH /api/v1/admin/variants/:id` (price, attributes, absolute stock, `compatibleModelIds`; stock can never go below what open orders have reserved), `GET/POST /api/v1/admin/staff`, `PATCH /api/v1/admin/staff/:id` (role, active, password reset; no self-lockout, never removes the last active owner; ends that user's sessions).
- Admin UI: product create + edit page with variant/stock editing (`/dashboard/products`, `/dashboard/products/:id`), staff manager (`/dashboard/staff`).
- Checkout: `/checkout` (state, city, neighborhood picker, payment choice, totals) then `POST /api/v1/orders`. The server recomputes prices and shipping, rejects COD outside Atbara with 400, reserves stock atomically, and returns a tracking code plus a one-time tracking token. Track page: `/track/:code?token=` (API: `GET /api/v1/orders/track/:code?token=`). Wrong code or wrong token both return 404.
- Order states created now: COD in Atbara goes straight to `CONFIRMED_COD` (stock stays reserved, no expiry). Prepaid goes to `AWAITING_PAYMENT` with a 30 minute reservation.
- Expiry: `POST /api/internal/sweep` with header `x-cron-secret` releases expired unpaid orders (status `EXPIRED_CANCELLED`, stock returned). It is disabled until `CRON_SECRET` is set. Call it every minute from a cron (Phase 2 moves this to a BullMQ worker). The DB is the source of truth; Redis only mirrors reservations.
- Guest order rate limit: `ORDER_RATE_LIMIT` per IP per hour (default 10).
- Live checks: `scripts/smoke.sh` (24) and `scripts/smoke-step3.sh` (47). Needs the app, seeded DB, Redis, psql, jq. Run the app with a high `ORDER_RATE_LIMIT` for the tests.

Not launch-ready yet: prepaid orders have no payment instructions or receipt upload until Phase 2, so they expire after 30 minutes. Use COD in Atbara only until then.

## Placeholders the owner must set

- Shipping fees: seeded as 2,000 SDG (Atbara) and 10,000 SDG (other states). The doc gives no prices.
- Atbara neighborhoods: only the 8 named in the doc. Add more via the dashboard later.
- Phone models: a starter list; ports/MagSafe flags editable later.
- Zone B cities: the 18 state capitals plus Berber, Shendi, Merowe, Omdurman.

## Next

Phase 2: payment methods (Bankak, Ocash, Fawry, Bravo manual receipt upload with replay-fraud checks, then SyberPay/Cashi webhooks), the finance review queue, shipments with waybill upload, WhatsApp notifications, and moving the expiry sweep to a BullMQ worker.

## Step 3: shipments and waybills (Phase 2b)
- Staff API: `GET /api/v1/admin/orders`, `GET /api/v1/admin/orders/:id` (signed waybill link, audit history), `POST .../transition` (PREPARE, DELIVER, DELIVERY_FAILED, CANCEL), `POST .../shipment` (multipart).
- Atbara (Zone A): `courierName`, `courierPhone?` -> OUT_FOR_LOCAL_DELIVERY. Other states (Zone B): `carrierType`, `carrierName`, `waybillNumber`, `driverOrOfficePhone`, `expectedArrival?`, `waybill` image (required, 5 MB, PNG/JPEG/WebP checked by magic bytes) -> SHIPPED_INTERCITY. Wrong shipment type for the zone gives 400.
- Stock is committed (stock and reserved both drop) on the first dispatch only. Re-dispatch after DELIVERY_FAILED (Atbara) does not commit twice. Cancelling after a failed delivery restocks.
- DELIVER on a COD order marks the COD payment VERIFIED. Cancel is COD only; prepaid cancel returns 409 until the refund flow exists.
- Customer tracking page shows courier/bus, waybill number, phone, expected date and the waybill photo (10-minute signed link).
- Dashboard: `/dashboard/orders` (filters) and `/dashboard/orders/:id` (action buttons and shipment form).
- `scripts/smoke-shipments.sh` (60 checks). `setOrderEventHandler` in `lib/fulfillment.ts` is the hook for step 4 notifications.

## Step 4: WhatsApp notifications (Phase 2c)
- Outbox table `notifications` (migration 20261202000000). Messages are queued inside the same transaction as the change (payment received/approved/rejected, preparing, out for delivery, shipped, delivered, delivery failed, cancelled). Order-created is queued right after the order is saved and never fails the order. A unique dedupe key makes queuing idempotent.
- `WHATSAPP_MODE=manual` (default): staff open `/dashboard/notifications`, tap "فتح واتساب" (wa.me link with the Arabic text) and then "تم الإرسال".
- `WHATSAPP_MODE=cloud`: the cron sweep (`POST /api/internal/sweep`, every minute) sends through the WhatsApp Business Cloud API (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`). Rows are claimed with a compare-and-set, so parallel sweeps never double send. Failures back off (2, 4, 8, 16 min) and become FAILED after 5 attempts; staff can retry or send by hand.
- Only the order-created message carries the secret tracking link; once a message is sent the token is replaced by `[hidden]` in the outbox.
- Tests: `node scripts/mock-whatsapp.mjs` plus two app instances (manual on 3100, cloud on 3101 with `WHATSAPP_API_BASE=http://localhost:4010`), then `bash scripts/smoke-notifications.sh`.
- Not done: Meta message templates. Cloud mode sends free-form text, which Meta only delivers inside the 24h customer window or to opted-in numbers. Business-initiated messages need approved templates. Wire them in `sender.send` once the owner's WhatsApp Business account has them.

## Step 5: SyberPay / Cashi webhooks (Phase 2d)
- `PaymentPort` pattern in `apps/web/lib/gateway.ts`: business code only sees `createSession`, `verify`, `parseEvent`. Providers: `SYBERPAY`, `MYCASHI`. A provider is enabled only when `GATEWAY_<PROVIDER>_SECRET` (16+ chars) is set. `/api/v1/payment-methods` lists enabled ones under `online`.
- Customer: `POST /api/v1/orders/:code/pay-online {token, provider}` returns `checkoutUrl`. The order stays AWAITING_PAYMENT (30 min hold continues). The tracking page shows the "ادفع إلكترونياً" buttons.
- Webhook: `POST /api/v1/webhooks/payments/:provider`, headers `x-timestamp` (unix seconds, max 5 min old) and `x-signature` = hex HMAC-SHA256(secret, `${timestamp}.${rawBody}`). Body: `{eventId, type: "payment.succeeded"|"payment.failed", sessionRef, orderRef, amount, currency}`.
- Handling: signature (constant time) -> parse -> idempotent insert into `webhook_events` (provider + eventId unique, same transaction as the state change) -> amount and currency must equal the order total in SDG -> order AWAITING_PAYMENT becomes PAID_CONFIRMED, payment VERIFIED, audit entry, WhatsApp message queued. Bad signatures store nothing and return 401.
- Odd cases return 200 (so the gateway stops retrying) and are listed for finance at `GET /api/v1/admin/webhook-events?attention=1` (payments:view): `AMOUNT_MISMATCH`, `UNKNOWN_SESSION`, `ORDER_REF_MISMATCH`, and `NEEDS_MANUAL_REVIEW` (money arrived but the order was already expired, cancelled or paid).
- IMPORTANT: this is a sandbox contract defined in this repo. SyberPay and Cashi have not supplied API documents or merchant keys. `GATEWAY_MODE=live` is intentionally not implemented. When the real documents arrive, adapt `createSession`, `verify` and `parseEvent` of the matching adapter only.
- Refunds for NEEDS_MANUAL_REVIEW payments are a manual finance task for now.
- Test: `bash scripts/smoke-gateways.sh` (app started with both gateway secrets, see the script header).

## Phase 3, step 1: 3D engine and asset pipeline
- Stack: three 0.170, @react-three/fiber 9, drei 10. Components in `apps/web/components/three-d/`:
  - `SceneCanvas`: one viewer. WebGL starts only if the device is not in Lite Mode, the viewer is within 200px of the screen, and a canvas slot is free. Leaving the screen frees the GPU context (`gl.dispose` + `forceContextLoss`).
  - `contextBudget`: Canvas Manager, at most 2 live WebGL contexts per page; others show their poster until a slot frees.
  - `useDeviceLite` + `decideLite` (packages/shared): Lite Mode on save-data, 2g, slow 3g (< 1.2 Mbps), <= 2 GB memory, <= 2 CPU cores, or no WebGL. The visitor's own choice (button, remembered in localStorage) wins, except "no WebGL".
  - `LiteFallback`: poster image (webp) or colour card, a few KB. The 3D code (three, drei, model, Draco) is not downloaded in Lite Mode.
  - `ModelViewer` / `ViewerScene`: drag to rotate, limited zoom, slow auto-spin, lights only (no CDN environment maps). Draco decoder is self-hosted in `public/draco/`; Meshopt is built in.
  - Placeholder shapes when a product has no .glb or the .glb is corrupt.
- PDP (`/products/[slug]`) now shows the viewer. First-load JS of the PDP is 126 kB (three is a separate lazy chunk).
- API: `POST /api/v1/admin/products/:id/assets-3d` (catalog:manage; glb <= 2.5 MB checked structurally, rejects external references; optional poster <= 300 KB; camera defaults; first asset is primary), `DELETE /api/v1/admin/assets-3d/:assetId`, public `GET /api/v1/products/:slug/3d`, public immutable files `GET /api/v1/assets/3d/:uuid.(glb|webp)` (only the `public3d/` prefix, never receipts).
- Tests: `bash scripts/smoke-3d.sh` (API, 37 checks), `node scripts/e2e-3d.mjs` (headless Chrome with software WebGL, 33 checks, screenshots in /tmp/e2e3d; needs `puppeteer-core` and Chrome), `scripts/make-test-glb.mjs` makes a valid sample .glb.

## Phase 3, step 2: color-shifting Hero
- Admin flags products `isFeaturedHero` (max 6 active; 409 beyond that). If fewer than 4 are flagged, the newest products with variants fill the gap. `heroBgHex` sets the colour.
- `/api/v1/storefront/home` returns `heroes`. The Hero renders above the home content: background colour changes per product, one shared 3D model slot (arc out/in), price with old price and discount, size chips, "Buy now" (adds to cart, opens /cart), phone cases go to the product page to pick a phone model.
- Text colour is computed (`readableText`) so contrast stays >= 4.5. Lite Mode: no canvas, colour and text still change. Reduced motion: no arc.
- Controls: arrows, thumbnails, keyboard (RTL: ArrowLeft = next).
- Tests: `scripts/e2e-hero.mjs` (needs the dev DB and psql; it unflags other hero products first), `tests/unit/contrast.test.ts`.

## Phase 3, step 3: Hang Rail / Bag Rail
- Home shows "على الشريط" (APPAREL) and "شريط الحقائب والإكسسوارات" (FASHION_ACC), newest 12 each, also in `/api/v1/storefront/home` as `rails.apparel` / `rails.bags`.
- Garments hang from a bar with a hanger and a price tag; swipe/drag scrolls, a slow drift runs until paused. Click opens a quick view (one 3D viewer, drag to rotate, sizes, add to cart, details link).
- Bottom controls: progress `01 / 12`, Pause/Resume Rail, Sound on/off (light tick, off by default), Replay.
- The rail itself is DOM/CSS (no WebGL context). Only the quick view uses a canvas (budget: Hero 1 + quick view 1 = 2). Lite Mode shows the 2D poster in the quick view. Reduced motion starts paused.
- Test: `BASE=http://localhost:3100 node scripts/e2e-rail.mjs`.

## Phase 3, step 4: Orbit Carousel + Drag the Wheel
- Home section "المدار": FASHION_ACC products and anything with accessory_subtype shoes/watch/smartwatch/earphones, newest 8 (`orbit` in `/api/v1/storefront/home`).
- All products sit on a ring in ONE canvas. The bottom wheel strip turns the ring by mouse/touch drag (snaps to the nearest item); ArrowLeft/ArrowRight also work. The ring drifts until paused ("إيقاف مؤقت"); reduced motion starts paused.
- Front product shows title, price, size chips from its variants (e.g. 40-46 for shoes; out-of-stock disabled), add to cart, and a link to the full details.
- Lite Mode: no canvas, the poster/colour card shows and the wheel still works.
- Context budget: a modal quick view (Hang Rail) takes priority; Hero/Orbit release their GPU contexts while it is open and resume after.
- Test: `BASE=http://localhost:3100 node scripts/e2e-orbit.mjs`.

## Phase 3, step 5: 360 Lab + Hotspots
- Home section "مختبر المعاينة 360°": phone accessories and fine accessories (newest 6, tabs), dark studio stage, free rotation, limited zoom (2..6), numbered 3D hotspots (click shows the spec), colour/edition buttons (tint the model, pick the variant for the cart), "إعادة الضبط" (Reset), add to cart. Data: `lab` in `/api/v1/storefront/home`.
- Lite Mode: no canvas; the spec list under the stage still shows every hotspot and its description.
- API: `PUT /api/v1/admin/assets-3d/{assetId}/hotspots` (catalog:manage) replaces all hotspots (max 12, label 1-80 chars, coords within -10..10). Positions are in the viewer's normalised space (model centred, fitted into a 1.7-unit box). The numbering follows the list order. The admin placement tool (step 7) will use this.
- Test: `BASE=http://localhost:3100 node scripts/e2e-lab.mjs`.

## Phase 3, step 6: Try the Look (Lookbooks)
- Home strip "جرّب الإطلالة" with depth of field (centre card large and sharp, others smaller and blurred). A card opens a side drawer: every piece with a checkbox and a size picker (stock-aware), the phone-model bar for model-specific phone accessories, the live total, "أضف الإطلالة كاملة للسلة" or "أضف القطع المختارة".
- Bundle discount is computed ONLY on the server (`apps/web/lib/bundle.ts`), in `/api/v1/cart/price` and in order creation. Rule: cart lines carry `lookbookId`; the discount applies when all products of the look are present on tagged lines (any size/colour). Sets = smallest tagged quantity; discount = pct x one unit of each product x sets. Partial looks, untagged lines, unknown or inactive looks get nothing. The order stores `discountSdg`, and the total = subtotal - discount + shipping.
- Admin API (catalog:manage): `GET/POST /api/v1/admin/lookbooks`, `PATCH/DELETE /api/v1/admin/lookbooks/{id}`. A look needs 2-6 variants of at least 2 products; discount 0-50%.
- Cart and checkout show the "خصم الإطلالة" line.
- Test: `BASE=http://localhost:3100 node scripts/e2e-look.mjs` (needs psql).


## Phase 3, step 7: admin 3D Studio and Lookbook manager
- Open the products list, then the product's Studio link (`/dashboard/products/{id}/studio`). Requires `catalog:manage`.
- Upload a structurally validated .glb (max 2.5 MB), optionally a poster. Live preview supports rotation, lighting (0.2-4), and saving the default camera position/FOV and light. Hero background and featured selection are editable here too.
- Place a hotspot by clicking a visible model surface, edit its title/description, then save. Empty titles are refused; max 12 points. Coordinates use the same centred 1.7-unit model space as the storefront Lab. Assets can be made primary or deleted.
- Asset metadata endpoint: `PATCH /api/v1/admin/assets-3d/{id}` with strict schema for `isPrimary` or `cameraDefaults`. Existing upload, hotspot PUT, and DELETE endpoints are reused.
- `/dashboard/lookbooks` creates 2-6-piece looks from at least two products, sets a 0-50% bundle discount, hides/shows or deletes looks. Bundle pricing remains server-side.
- Preview fix: keep the Canvas mounted while saving its camera. Camera changes apply in the scene without remounting. GPU cleanup now depends on the actual renderer, not a changing callback. No hidden-marker retention workaround is needed.
- Test: `BASE=http://localhost:3100 node scripts/e2e-studio.mjs` (headless Chrome, psql, development DB and seeded roles). Screenshots: `/tmp/e2estudio/studio.png` and `lookbooks.png`.

### Phase 3 completion verification
- Production build and TypeScript check passed; all 39 unit tests passed.
- Studio and all six storefront browser suites passed: 3d, hero, rail, orbit, lab, look. Software WebGL was used, not a physical GPU/device performance test.
- All seven smoke scripts passed: base, step3, 3d, payments, shipments, gateways, notifications. Gateway tests use sandbox HMAC secrets; notifications use a local WhatsApp mock, not a live provider send.
- Screenshots were visually inspected: Arabic RTL studio, visible numbered model hotspot, editable point panel, lighting/camera controls, and lookbook manager. The grey cuboid is a generated test .glb, not a real product model.
- These checks establish the implemented Phase 3 development scope, not production readiness or complete delivery of every phase in the engineering document.

### Remaining launch/integration gaps
- Real product .glb assets and a Draco-compressed asset have not been exercised; no human acceptance click-through or physical-device FPS/3G measurements.
- Docker Compose and R2 storage are not verified in this environment.
- SyberPay/Cashi use sandbox-only, repo-defined HMAC contracts; real vendor API documentation and keys remain necessary. Owner payout details and live WhatsApp delivery still need production configuration.
- No refund/return flows or perceptual hash. Hotspot markers do not use geometry occlusion; model tint changes shared materials.
- The rails use DOM/CSS; the storefront permits up to two active canvases and prioritises the modal viewer. No claim of one canvas for the entire page.


## Phase 4: testing and launch readiness (in progress)
- Real-stack race test (doc 7.2): 10 guests order the last item at the same moment; exactly 1 gets 201, the other 9 get a clean 409, available stock ends at 0 with physical 1 / reserved 1 (never negative), one open order, and a late guest gets 409. Run: `BASE=http://localhost:3100 node scripts/itest-race.mjs` (needs psql, dev DB, seeded roles). Complements the in-memory unit race test in `tests/integration/inventory.test.ts`. Duplicate bank-reference rejection, webhook signature verification and the 30-minute hold sweep are covered by `scripts/smoke-payments.sh` and `scripts/smoke-gateways.sh`.
- Full guest journeys in a browser (doc 7.2 paths 1 and 2): `BASE=http://localhost:3100 node scripts/e2e-journeys.mjs`. Path 1: Atbara guest opens Try the Look, sets a phone model, adds the whole set, checks out COD and lands on a COD-confirmed tracking page. Path 2: Port Sudan guest picks a phone model on the PDP, adds the compatible case, sees prepaid-only checkout, uploads a bank receipt, the verifier approves, the dispatcher prepares and dispatches, and the tracking page shows "تم الشحن" with the waybill number. Screenshots: `/tmp/e2ejourneys/j1-track.png`, `j2-track.png` (the waybill photo shows as alt text only because the test waybill is a synthetic header-only PNG).
- Still open for Phase 4: performance checks on real Sudanese 3G/4G devices and networks (Lighthouse CI + throttling are only a local approximation), security review, production launch, and backup/monitoring setup. These need the owner's production inputs (hosting, real gateway keys, live WhatsApp, real product models).


## Phase 4, step 2: backup/restore, launch checklist, dependency audit
- `bash scripts/backup.sh [dir]` dumps every public table to per-table CSV (psql `\copy`, client-side, works with any psql/pg major mismatch) plus a tar of the private file storage (receipts, waybills) into `backup-<timestamp>/`. `bash scripts/restore.sh <backup-dir> [target-db]` restores into a database that already has the schema (`npm run db:migrate` first): truncates with FK checks suspended, loads every CSV, unpacks the files. Verified end to end: 24 tables, row counts identical before/after a round trip into a scratch database.
- Suggested production cron: `0 4 * * * cd /path/to/app && bash scripts/backup.sh /backups` plus off-server copy of `/backups`.
- Dependency audit (`npm audit --omit=dev`): 7 remaining advisories, none fixable without breaking upgrades. PostCSS (3 advisories) and deepmerge-ts/effect come through the Next/Prisma toolchain; the zod advisory (memory exhaustion on oversized collections, GHSA-mrhx-c7xc-m3w5) is the only runtime-input one and needs the breaking zod 4 upgrade. Plan that upgrade deliberately, then rerun the full suite.

### Launch-readiness checklist (owner inputs marked [OWNER])
- [ ] [OWNER] Hosting + domain + TLS; set `PUBLIC_BASE_URL`.
- [ ] [OWNER] Real SyberPay/Cashi credentials and confirmed webhook contract (replace sandbox HMAC secrets).
- [ ] [OWNER] WhatsApp Business Cloud API token + phone number id, or keep manual mode.
- [ ] [OWNER] R2 (or equivalent) bucket for private files; set `STORAGE_DRIVER=r2` and its keys.
- [ ] [OWNER] Owner phone/password seed values; rotate all dev secrets (`CRON_SECRET`, `STORAGE_SIGNING_SECRET`, gateway secrets).
- [ ] [OWNER] Real product .glb models (Draco/KTX2) and posters.
- [ ] Daily backup cron (scripts above) + restore drill.
- [ ] Monitoring: `/api/v1/health` (db + redis) on an uptime checker; cron for `/api/internal/sweep` with `CRON_SECRET`.
- [ ] zod 4 upgrade + full suite re-run.
- [ ] Real-device 3G/4G performance pass inside Sudan (fps, Lite Mode trigger).
- [x] Full automated suites green (unit 39, smokes 7, e2e 7 browser suites, journeys, race).


## Phase 4, step 3: local performance approximation (Lighthouse)
- Measured with `npx lighthouse <url> --only-categories=performance` (mobile profile, simulated throttling, software WebGL). This is an approximation, not a substitute for real Sudanese 3G/4G device testing.
- Home page: performance 0.87, LCP 0.8 s, FCP 0.8 s, TBT 530 ms, CLS 0, total 153 KiB.
- Product page with 3D model: performance 0.76, LCP 0.7 s, TBT 1,170 ms, CLS 0, total 137 KiB. TBT is the expected hotspot (three.js parse/compile); the lazy three chunk keeps LCP and transfer low.
- Combined with the existing checks: WebGL context budget tests prove no context leaks across navigation (scripts/e2e-3d.mjs), and Lite Mode paths are covered by the rail/lab e2e suites.
