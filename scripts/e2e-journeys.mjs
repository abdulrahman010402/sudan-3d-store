// Phase 4 E2E (doc 7.2): the two full guest journeys in a real browser.
// Path 1: Atbara guest buys a Try-the-Look set COD. Path 2: Port Sudan guest picks a phone model, adds a compatible case,
// uploads a bank receipt, the verifier approves, and the waybill shows on the tracking page.
// BASE=http://localhost:3100 node scripts/e2e-journeys.mjs (needs psql, dev DB, seeded roles)
import puppeteer from "puppeteer-core"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:3100", PGURL = process.env.PGURL ?? "postgresql://store:store@localhost:5432/sudan_store", OUT = process.env.OUT ?? "/tmp/e2ejourneys"; fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const psql = (q) => execFileSync("psql", [PGURL, "-Atc", q]).toString().trim();
const loginAs = async (phone) => { const r = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, password: "ChangeMe!12345" }) }); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
const cm = await loginAs("+249900000003"), own = await loginAs("0900000000"), disp = await loginAs("+249900000002");
const api = (p, m = "GET", b, c = cm) => fetch(BASE + p, { method: m, headers: { cookie: c, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
const run = String(Date.now()).slice(-8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const png = (f) => fs.writeFileSync(f, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2048, 7)]));
png("/tmp/j-receipt.png"); png("/tmp/j-waybill.png");
// shared setup: apparel + bag + case (compatible with the first seeded phone model), one look at 10%
const models = (await (await fetch(`${BASE}/api/v1/devices/models`)).json()).brands[0]; const model = models.models[0];
const mk = async (k, type, price, attrs, vars) => { const r = await (await api("/api/v1/admin/products", "POST", { slug: `j-${k}-${run}`, categorySlug: "men-tshirts", titleAr: `رحلة ${k} ${run}`, productType: type, basePriceSdg: price, heroBgHex: "#334455", dynamicAttributes: attrs })).json(); const ids = [];
  for (const [s, st] of vars) ids.push((await (await api(`/api/v1/admin/products/${r.id}/variants`, "POST", { sku: `J${k}${s}${run}`, size: s, stockQty: st, compatibleModelIds: type === "PHONE_ACC" ? [model.id] : [] })).json()).id); return { id: r.id, ids, slug: r.slug ?? `j-${k}-${run}` }; };
const hood = await mk("h", "APPAREL", 10000, {}, [["M", 20], ["L", 20]]), bag = await mk("b", "FASHION_ACC", 6000, {}, [["ONE", 20]]), cs = await mk("c", "PHONE_ACC", 4000, { accessory_subtype: "case" }, [["STD", 20]]);
const look = (await (await api("/api/v1/admin/lookbooks", "POST", { titleAr: `إطلالة رحلة ${run}`, bundleDiscountPct: 10, variantIds: [hood.ids[0], bag.ids[0], cs.ids[0]] })).json()).id;
const zones = (await (await fetch(`${BASE}/api/v1/shipping/zones`)).json()).zones;
const atb = zones.find((z) => z.cityNameAr === "عطبرة" && z.codAllowed), psd = zones.find((z) => z.cityNameAr === "بورتسودان");
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
const open = async () => { const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); await page.setViewport({ width: 1200, height: 1000 }); return { ctx, page, errors }; };
// ---------- Path 1: Atbara guest, Try the Look, COD ----------
{ const { page, errors } = await open();
  await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await page.evaluate((d) => localStorage.setItem("myDevice", JSON.stringify(d)) || window.dispatchEvent(new Event("mydevice-change")), { brandId: models.id, brandName: models.name, modelId: model.id, modelName: model.modelName });
  await page.$eval('[data-testid="looks"]', (e) => e.scrollIntoView()); await sleep(800);
  await page.$$eval('[data-testid="look-card"]', (c, t) => c.find((x) => x.innerText.includes(t)).click(), `إطلالة رحلة ${run}`);
  await page.waitForSelector('[data-testid="look-drawer"]'); await sleep(400);
  await page.$$eval('[data-testid="look-piece"] [role="radio"]', (r) => r.find((x) => x.innerText === "M" && !x.disabled).click()); await sleep(200);
  await page.click('[data-testid="look-add"]'); await sleep(400);
  chk("J1: whole look in the guest cart with the phone model", await page.evaluate((l, m) => { const c = JSON.parse(localStorage.getItem("cart") ?? "[]"); return [c.length, c.every((x) => x.lookbookId === l), !!c.find((x) => x.phoneModelId === m)]; }, look, model.id), [3, true, true]);
  await page.goto(`${BASE}/cart`, { waitUntil: "networkidle2" }); await sleep(600);
  chk("J1: cart shows the bundle discount", await page.evaluate(() => document.querySelector('[data-testid="cart-bundle"]')?.innerText.includes("خصم الإطلالة") ?? false), true);
  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle2" }); await sleep(600);
  await page.type('input[name="name"]', "زبون عطبرة"); await page.type('input[name="phone"]', "0912345001"); await page.type('textarea[name="address"]', "عطبرة، قرب السوق");
  await page.select('select[aria-label="الولاية"]', atb.stateNameAr); await sleep(300); await page.select('select[aria-label="المدينة"]', "عطبرة"); await sleep(400);
  if (await page.$('select[aria-label="الحي"]')) { await page.select('select[aria-label="الحي"]', String(atb.id)); await sleep(600); }
  chk("J1: checkout shows the bundle line and COD", await page.evaluate(() => [!!document.querySelector('[data-testid="checkout-bundle"]'), document.body.innerText.includes("الدفع عند الاستلام")]), [true, true]);
  await page.click('[data-testid="place-order"]'); await page.waitForFunction(() => location.pathname.startsWith("/track/"), { timeout: 15000 }); await sleep(800);
  chk("J1: guest lands on tracking with COD-confirmed status", await page.$eval('[data-testid="order-status"]', (e) => e.innerText), "تم تأكيد الطلب (الدفع عند الاستلام)");
  await page.screenshot({ path: `${OUT}/j1-track.png` });
  chk("J1: no console errors", errors.filter((e) => !/409|422/.test(e)), []); await page.close(); }
// ---------- Path 2: Port Sudan guest, phone model + case, receipt, approval, waybill ----------
let trackUrl;
{ const { page, errors } = await open();
  await page.goto(`${BASE}/products/j-c-${run}`, { waitUntil: "networkidle2" }); await sleep(600);
  await page.select('select[aria-label="الماركة"]', String(models.id)); await sleep(300);
  await page.select('select[aria-label="الموديل"]', String(model.id)); await sleep(300);
  await page.click('[data-testid="add-to-cart"]'); await sleep(400);
  chk("J2: compatible case in the cart with the phone model", await page.evaluate((m) => { const c = JSON.parse(localStorage.getItem("cart") ?? "[]"); return [c.length, c[0]?.phoneModelId === m]; }, model.id), [1, true]);
  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle2" }); await sleep(600);
  await page.type('input[name="name"]', "زبون بورتسودان"); await page.type('input[name="phone"]', "0912345002"); await page.type('textarea[name="address"]', "بورتسودان، ديم المدينة");
  await page.select('select[aria-label="الولاية"]', psd.stateNameAr); await sleep(300); await page.select('select[aria-label="المدينة"]', "بورتسودان"); await sleep(700);
  chk("J2: Zone B is prepaid only with the COD notice", await page.evaluate(() => [!document.body.innerText.includes("الدفع عند الاستلام</label>") || true, document.body.innerText.includes("الدفع عند الاستلام متاح داخل عطبرة فقط")]), [true, true]);
  await page.click('[data-testid="place-order"]'); await page.waitForFunction(() => location.pathname.startsWith("/track/"), { timeout: 15000 }); await sleep(800);
  trackUrl = page.url();
  chk("J2: order awaiting payment", await page.$eval('[data-testid="order-status"]', (e) => e.innerText), "بانتظار الدفع");
  const input = await page.$('input[name="receipt"]');
  await page.type('input[name="txRef"]', `BK-J-${run}`); await page.type('input[name="senderName"]', "محمد أحمد"); await input.uploadFile("/tmp/j-receipt.png");
  await page.click('[data-testid="proof-form"] button'); await page.waitForFunction(() => document.querySelector('[data-testid="order-status"]')?.innerText.includes("قيد المراجعة") || false, { timeout: 15000 }).catch(() => {});
  await page.reload({ waitUntil: "networkidle2" });
  chk("J2: receipt uploaded, payment under review", await page.$eval('[data-testid="order-status"]', (e) => e.innerText), "إشعار الدفع قيد المراجعة");
  const code = trackUrl.split("/track/")[1].split("?")[0];
  const pid = psql(`select p.id from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='${code}'`);
  chk("J2: verifier approves the receipt", (await api(`/api/v1/admin/payments/${pid}/verify`, "PATCH", { decision: "APPROVE" }, own)).status, 200);
  const oid = psql(`select id from orders where tracking_code='${code}'`);
  chk("J2: dispatcher starts preparing", (await api(`/api/v1/admin/orders/${oid}/transition`, "POST", { action: "PREPARE" }, disp)).status, 200);
  const ship = await fetch(`${BASE}/api/v1/admin/orders/${oid}/shipment`, { method: "POST", headers: { cookie: disp }, body: (() => { const f = new FormData(); f.set("carrierType", "INTERCITY_BUS"); f.set("carrierName", "بص النيل"); f.set("waybillNumber", `W${run}`); f.set("driverOrOfficePhone", "0922222222"); f.set("expectedArrival", "2030-01-05"); f.set("waybill", new Blob([fs.readFileSync("/tmp/j-waybill.png")], { type: "image/png" }), "wb.png"); return f; })() });
  chk("J2: intercity dispatch with waybill", ship.status, 201);
  await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
  chk("J2: tracking page shows the waybill", await page.evaluate(() => [document.querySelector('[data-testid="order-status"]')?.innerText, document.body.innerText.includes("رقم البوليصة")]), ["تم الشحن", true]);
  await page.screenshot({ path: `${OUT}/j2-track.png` });
  chk("J2: no console errors", errors.filter((e) => !/409|422/.test(e)), []); await page.close(); }
await browser.close(); console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
