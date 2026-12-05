# Sudan 3D Store | متجر السودان 3D

**A 3D WebGL e-commerce store built for Sudan (starting in Atbara): Arabic RTL, cash on delivery in Atbara, prepaid orders with receipt review elsewhere, and a Lite Mode for weak phones and slow networks.**

**أهلاً وسهلاً 👋** دا متجر إلكتروني بتقنية 3D مصمم للسودان، بيبدأ من عطبرة. الواجهة عربي (من اليمين لليسار)، الدفع كاش عند الاستلام داخل عطبرة، والدفع المسبق (بنكك وغيره) مع مراجعة الإيصال لبقية الولايات، ووضع خفيف (Lite Mode) للموبايلات الضعيفة والنت البطيء.

> Status: development build. It runs end to end locally, but it is **not production-launched**. See [Known limits](#known-limits).

## Screenshots

Real captures from the local build are in [`docs/screenshots`](docs/screenshots):

| Hero | 360 view | Product Lab |
| --- | --- | --- |
| ![Hero](docs/screenshots/hero.png) | ![Orbit](docs/screenshots/orbit-360.png) | ![Lab](docs/screenshots/lab.png) |

Add your own images to that folder (for example `storefront-mobile.png`, `admin-studio.png`) and link them here.

## Features

**Storefront**
- Arabic RTL, mobile first.
- 3D hero, 360 orbit viewer, product Lab with hotspots, and "Try the Look" lookbooks with bundle discounts.
- Lite Mode: posters instead of 3D, one WebGL canvas at a time, glb size budget of 2.5 MB.
- Phone accessory matcher ("جهازك الذكي"): compatibility badges, blocks adding a case to the cart until a compatible phone model is chosen.
- Guest cart and guest checkout with tracking code and tracking page.

**Orders and payments**
- COD only in Atbara (Zone A), enforced on the server. Other states are prepaid.
- Manual payment (Bankak, Ocash, Fawry, Bravo) with receipt upload, replay-fraud checks and a finance review queue.
- Sandbox webhooks for SyberPay and Cashi (real integration needs their API docs and keys).
- Stock: reserved at order creation, committed at dispatch, released on cancel or expiry. The database is the source of truth.
- Shipments: local courier (Atbara) and intercity carrier with waybill photo.
- WhatsApp notifications through an outbox (manual wa.me links by default, Cloud API optional).

**Admin**
- Role based dashboard (owner, verifier, dispatcher, content manager).
- Products, variants, stock, staff, orders, payments, shipments.
- 3D Studio: upload models, place hotspots, build lookbooks.
- Append-only audit log.

## Tech stack

Next.js 15, React, TypeScript, Tailwind, three.js / react-three-fiber, Prisma, PostgreSQL 16, Redis 7, npm workspaces, Vitest, Docker Compose for local services.

```
apps/web            Next.js app (storefront, admin, API routes)
packages/core       domain logic (inventory, shipping policy, RBAC)
packages/database   Prisma schema, migrations, seed
packages/shared     shared types and validators
scripts             smoke tests, browser E2E, race test, backup/restore
tests               unit tests
docs                development log and screenshots
```

## Setup

Requirements: Node 20+, Docker (for PostgreSQL and Redis).

```bash
git clone https://github.com/abdulrahman010402/sudan-3d-store.git
cd sudan-3d-store
cp .env.example .env     # on Windows PowerShell: copy .env.example .env
npm run setup            # install, start Postgres + Redis, migrate, seed
npm run dev              # http://localhost:3000
```

Check it works: open `http://localhost:3000/api/v1/health`. You should see `{"ok":true,"db":true,"redis":true}`.

Useful commands: `npm test`, `npm run typecheck`, `npm run build`, `npm run db:reset && npm run db:seed`.

No Docker? Point `DATABASE_URL` and `REDIS_URL` in `.env` at any PostgreSQL 16 and Redis 7 (Upstash works).

## Configuration and secrets

- `.env` is git-ignored. Only `.env.example` is committed, and it contains **development placeholders only**.
- Before any shared or live deployment, change: `SEED_OWNER_PASSWORD`, `CRON_SECRET`, `STORAGE_SIGNING_SECRET`, database credentials, and set gateway/WhatsApp secrets (`GATEWAY_*`, `WHATSAPP_TOKEN`) only in the host's secret settings.
- The seed creates dev staff accounts with the dev password. Run with `SEED_DEV_STAFF=false` outside local development.
- Test scripts under `scripts/` contain the same dev placeholder password for local runs only.

## Known limits

- Payment gateways are sandbox only until real merchant keys and API docs exist.
- Performance was measured only locally with Lighthouse (simulated mobile): home 0.87, product page 0.76 (one run each). Real Sudan networks and real phones are not tested.
- `scripts/backup.sh` and `scripts/restore.sh` are prototypes: no single consistent snapshot, restore is not transactional, and sequences are not reset. Do not rely on them for production.
- A dependency audit ran (`npm audit`), but there has been no full security review. Do one before going live.
- No real product 3D models are included; test models are synthetic.

Full step-by-step history: [`docs/DEVELOPMENT-LOG.md`](docs/DEVELOPMENT-LOG.md).

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Abdulrahman Mohammed.

---
Built by Abdulrahman Mohammed, Atbara, Sudan.
