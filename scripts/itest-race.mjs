// Phase 4 integration: the doc's headline race — 10 guests buy the last item at the same moment, exactly 1 succeeds, stock never goes negative.
// Against the REAL stack (Next API + Postgres + Redis). BASE=http://localhost:3100 node scripts/itest-race.mjs (needs psql)
import { execFileSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:3100", PGURL = process.env.PGURL ?? "postgresql://store:store@localhost:5432/sudan_store";
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const psql = (q) => execFileSync("psql", [PGURL, "-Atc", q]).toString().trim();
const loginAs = async (phone) => { const r = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, password: "ChangeMe!12345" }) }); return r.headers.getSetCookie().map((c) => c.split(";")[0]); };
const cookie = (await loginAs("+249900000003")).join("; ");
const api = (p, m = "GET", b, c = cookie) => fetch(BASE + p, { method: m, headers: { cookie: c, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
const run = String(Date.now()).slice(-8), slug = `race-${run}`;
const p = await (await api("/api/v1/admin/products", "POST", { slug, categorySlug: "phone-accessories", titleAr: `قطعة سباق ${run}`, productType: "PHONE_ACC", basePriceSdg: 5000, heroBgHex: "#223344", dynamicAttributes: { accessory_subtype: "earphones" } })).json();
const v = await (await api(`/api/v1/admin/products/${p.id}/variants`, "POST", { sku: `R${run}`, colorName: "أسود", colorHex: "#111111", stockQty: 1 })).json();
const zones = (await (await fetch(`${BASE}/api/v1/shipping/zones`)).json()).zones; const atb = zones.find((z) => z.cityNameAr === "عطبرة").id;
// 10 guests, same instant, same last item
const results = await Promise.all(Array.from({ length: 10 }, (_, i) =>
  api("/api/v1/orders", "POST", { items: [{ variantId: v.id, qty: 1 }], zoneId: atb, paymentPolicy: "COD", guestName: `زبون ${i}`, guestPhone: `0910000${String(i).padStart(3, "0")}`, addressDetails: "عطبرة" }, "").then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }))));
const codes = results.map((r) => r.status).sort();
const wins = results.filter((r) => r.status === 201);
chk("exactly 1 guest got the last item (201), 9 rejected (409)", [codes[0], wins.length, results.filter((r) => r.status === 409).length], [201, 1, 9]);
chk("winner holds a real order with the item", [typeof wins[0]?.j.trackingCode, wins[0]?.j.items?.length ?? wins[0]?.j.totalSdg != null], ["string", true]);
chk("available stock 0: physical 1, reserved 1, never negative", psql(`select stock_qty||','||reserved_qty||','||(stock_qty-reserved_qty) from product_variants where id='${v.id}'`), "1,1,0");
chk("exactly one order line reserved the variant", psql(`select count(*) from order_items where variant_id='${v.id}'`), "1");
chk("no second reservation leaked into Redis-era state: one open order only", psql(`select count(*) from order_items oi join sub_orders so on so.id=oi.sub_order_id join orders o on o.id=so.order_id where oi.variant_id='${v.id}' and o.status not in ('CANCELLED')`), "1");
// now that the item is gone, a new guest gets a clean 409, not a 5xx
const late = await api("/api/v1/orders", "POST", { items: [{ variantId: v.id, qty: 1 }], zoneId: atb, paymentPolicy: "COD", guestName: "متأخر", guestPhone: "0915555555", addressDetails: "عطبرة" }, "");
chk("sold-out item: clean 409 for the next guest", late.status, 409);
console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
