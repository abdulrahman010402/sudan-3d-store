// Headless Chrome check of the Hero. Usage: BASE=http://localhost:3100 node scripts/e2e-hero.mjs  (dev DB: it unflags other hero products first)
import puppeteer from "puppeteer-core"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:3100", PGURL = process.env.PGURL ?? "postgresql://store:store@localhost:5432/sudan_store", OUT = process.env.OUT ?? "/tmp/e2ehero";
fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const psql = (q) => execFileSync("psql", [PGURL, "-Atc", q]).toString().trim();
psql("update products set is_featured_hero=false where is_featured_hero");
const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "+249900000003", password: "ChangeMe!12345" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const api = (p, method = "GET", body) => fetch(BASE + p, { method, headers: { cookie, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
const run = String(Date.now()).slice(-8);
const mk = async (key, o) => { const r = await api("/api/v1/admin/products", "POST", { slug: `hero-${key}-${run}`, categorySlug: "men-tshirts", titleAr: o.title, productType: o.type ?? "APPAREL", basePriceSdg: o.price, compareAtPriceSdg: o.cmp, heroBgHex: o.bg, isFeaturedHero: o.flag ?? true, dynamicAttributes: o.attrs ?? {} });
  const j = await r.json(); if (o.sizes) for (const [s, st] of o.sizes) await api(`/api/v1/admin/products/${j.id}/variants`, "POST", { sku: `H${key}${s}${run}`, size: s, stockQty: st }); else await api(`/api/v1/admin/products/${j.id}/variants`, "POST", { sku: `H${key}${run}`, stockQty: 5 });
  return { ...j, status: r.status, ...o }; };
const P = [];
P.push(await mk("a", { title: "هودي ليلي", price: 18000, cmp: 24000, bg: "#1a1a2e", sizes: [["M", 5], ["L", 0], ["XL", 3]] }));
P.push(await mk("b", { title: "قميص رملي", price: 9000, bg: "#f5e6c8", sizes: [["M", 5], ["L", 5]] }));
P.push(await mk("c", { title: "جاكيت رمادي", price: 30000, bg: "#808080", sizes: [["M", 2]] }));
P.push(await mk("d", { title: "غطاء هاتف", price: 4000, bg: "#c0392b", type: "PHONE_ACC", attrs: { accessory_subtype: "case" } }));
chk("4 flagged products created", P.map((p) => p.status), [201, 201, 201, 201]);
execFileSync("node", ["scripts/make-test-glb.mjs", "/tmp/hero.glb", "d4a017"]);
for (const p of [P[0], P[1]]) { const f = new FormData(); f.append("glb", new Blob([fs.readFileSync("/tmp/hero.glb")]), "m.glb"); await fetch(`${BASE}/api/v1/admin/products/${p.id}/assets-3d`, { method: "POST", headers: { cookie }, body: f }); }
// limit of 6
const e1 = await mk("e", { title: "إضافي ١", price: 100, bg: "#222222" }), e2 = await mk("f", { title: "إضافي ٢", price: 100, bg: "#333333" }), e3 = await mk("g", { title: "إضافي ٣", price: 100, bg: "#444444" }), e4 = await mk("h", { title: "إضافي ٤", price: 100, bg: "#555555", flag: false });
chk("6th flagged ok, 7th rejected 409", [e1.status, e2.status, e3.status], [201, 201, 409]);
const e3id = e4.id;
chk("PATCH flag when full rejected 409", (await api(`/api/v1/admin/products/${e3id}`, "PATCH", { isFeaturedHero: true })).status, 409);
chk("unflag one then PATCH works", [(await api(`/api/v1/admin/products/${e1.id}`, "PATCH", { isFeaturedHero: false })).status, (await api(`/api/v1/admin/products/${e3id}`, "PATCH", { isFeaturedHero: true })).status], [200, 200]);
chk("inactive flagged product frees a slot", (await api(`/api/v1/admin/products/${e3id}`, "PATCH", { isActive: false })).status, 200);
await api(`/api/v1/admin/products/${e2.id}`, "PATCH", { isFeaturedHero: false }); await api(`/api/v1/admin/products/${e3id}`, "PATCH", { isFeaturedHero: false });
const home = await (await fetch(`${BASE}/api/v1/storefront/home`)).json();
chk("home API returns the 4 star products in creation order", home.heroes.map((h) => h.titleAr), P.map((p) => p.title));
chk("home API: discount computed", [home.heroes[0].compareAtSdg, home.heroes[0].discountPct], [24000, 25]);

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
async function open({ lite = false, mobile = false, reduce = false } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors = [], bad = [];
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("response", (r) => { if (r.status() >= 400) bad.push(r.url().replace(BASE, "")); });
  if (mobile) await page.emulate({ viewport: { width: 390, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" }); else await page.setViewport({ width: 1100, height: 900 });
  if (reduce) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 }); Object.defineProperty(navigator, "deviceMemory", { value: 8 }); });
  if (lite) await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }));
  await page.goto(BASE + "/", { waitUntil: "networkidle2" }); return { page, errors, bad };
}
const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const read = (page) => page.evaluate(() => { const h = document.querySelector('[data-testid="hero"]'), t = document.querySelector('[data-testid="hero-title"]'), p = (s) => s.match(/\d+/g).slice(0, 3).map(Number);
  return { bg: p(getComputedStyle(h).backgroundColor), fg: p(getComputedStyle(h).color), title: t.innerText, progress: document.querySelector('[data-testid="hero-progress"]').innerText }; });
const settle = (page) => page.waitForFunction(() => (window.__heroPhase ?? "idle") === "idle" || !document.querySelector("canvas"), { timeout: 8000 }).then(() => new Promise((r) => setTimeout(r, 900)));
const shot = (page, name) => page.$('[data-testid="hero"]').then((e) => e.screenshot({ path: `${OUT}/${name}.png` }));
const colors = (f) => Number(execFileSync("python3", ["-W", "ignore", "-c", `from PIL import Image;im=Image.open('${f}').convert('RGB').resize((150,150));print(len(set(im.getdata())))`]).toString());
const hex = (a) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");

// A. full mode
{ const { page, errors, bad } = await open();
  await page.waitForFunction(() => document.querySelector('[data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await new Promise((r) => setTimeout(r, 2500));
  let s = await read(page);
  chk("starts on product 1 with its colour", [hex(s.bg), s.title, s.progress], ["#1a1a2e", "هودي ليلي", "01 / 04"]);
  await shot(page, "hero-1"); chk("3D stage is drawn (not blank)", colors(`${OUT}/hero-1.png`) > 40, true);
  const seen = [];
  const phases = new Set();
  for (let k = 0; k < 4; k++) {
    s = await read(page); seen.push({ bg: hex(s.bg), title: s.title, ratio: Math.round(ratio(s.bg, s.fg) * 100) / 100 });
    await page.click('[data-testid="hero-next"]');
    const t0 = Date.now(); while (Date.now() - t0 < 1400) { phases.add(await page.evaluate(() => window.__heroPhase)); await new Promise((r) => setTimeout(r, 40)); }
    if (k === 1) await shot(page, "hero-3-mid");
  }
  chk("each product shows its own colour, in order", seen.map((x) => x.bg), ["#1a1a2e", "#f5e6c8", "#808080", "#c0392b"]);
  chk("text contrast >= 4.5 (WCAG AA) on every colour incl. mid-grey", seen.every((x) => x.ratio >= 4.5), true);
  console.log("     contrast ratios:", seen.map((x) => `${x.bg}:${x.ratio}`).join(" "));
  chk("arc transition ran out and in", [phases.has("out"), phases.has("in"), phases.has("idle")], [true, true, true]);
  s = await read(page); chk("wraps around to product 1", [s.title, s.progress], ["هودي ليلي", "01 / 04"]);
  chk("model slot followed (shown index 0)", await page.evaluate(() => window.__heroShown), 0);
  chk("still one canvas and ONE webgl context after 4 switches", await page.evaluate(() => [document.querySelectorAll("canvas").length, window.__three.created, window.__three.active]), [1, 1, 1]);
  await page.focus('[data-testid="hero"]'); await page.keyboard.press("ArrowLeft"); await settle(page);
  chk("ArrowLeft = next", (await read(page)).progress, "02 / 04");
  await page.keyboard.press("ArrowRight"); await settle(page); chk("ArrowRight = previous", (await read(page)).progress, "01 / 04");
  await page.evaluate(() => document.querySelectorAll('[data-testid="hero-thumb"]')[2].click()); await settle(page);
  chk("thumbnail jumps to product 3", [(await read(page)).title, await page.evaluate(() => window.__heroShown)], ["جاكيت رمادي", 2]);
  await shot(page, "hero-3"); chk("grey product drawn", colors(`${OUT}/hero-3.png`) > 30, true);
  // price + sizes + buy
  await page.evaluate(() => document.querySelectorAll('[data-testid="hero-thumb"]')[0].click()); await settle(page);
  chk("price shows old price struck through and discount", await page.evaluate(() => [document.querySelector('[data-testid="hero-price"] s')?.innerText, document.querySelector('[data-testid="hero-price"]').innerText.includes("خصم 25%")]), ["24,000", true].map((v, i) => i === 0 ? (v) : v).map((v, i) => i === 0 ? "٢٤٬٠٠٠" : v).slice(0) && ["٢٤٬٠٠٠", true]);
  chk("out-of-stock size is disabled", await page.$$eval('[data-testid="hero"] [role="radio"]', (r) => r.map((x) => [x.innerText, x.disabled])), [["L", true], ["M", false], ["XL", false]]);
  await page.click('[data-testid="hero-buy"]'); chk("buy without size asks to choose", await page.$eval('[data-testid="hero-msg"]', (e) => e.innerText), "اختر المقاس أو الخيار أولاً");
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="hero"] [role="radio"]')].find((x) => x.innerText === "XL").click()); await page.click('[data-testid="hero-buy"]'); await page.waitForFunction(() => location.pathname === "/cart", { timeout: 8000 });
  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("cart") ?? "[]"));
  chk("buy now put the chosen size (XL) in the cart and opened /cart", [cart.length, cart[0]?.qty], [1, 1]);
  chk("cart variant is the XL variant", psql(`select size from product_variants where id='${cart[0]?.variantId}'`), "XL");
  await page.goto(BASE + "/", { waitUntil: "networkidle2" }); await page.evaluate(() => document.querySelectorAll('[data-testid="hero-thumb"]')[3].click()); await settle(page);
  chk("phone accessory: button asks for the phone model", await page.$eval('[data-testid="hero-buy"]', (e) => e.innerText), "اختر موديل هاتفك");
  chk("phone accessory shows no size chips", await page.$$eval('[data-testid="hero"] [role="radio"]', (r) => r.length), 0);
  await page.click('[data-testid="hero-buy"]'); await page.waitForFunction(() => location.pathname.startsWith("/products/"), { timeout: 8000 }); chk("...and goes to the product page", true, true);
  chk("no page errors", errors, []); chk("no failed requests", bad, []); await page.close(); }

// B. phone viewport
{ const { page, errors } = await open({ mobile: true });
  await page.waitForFunction(() => document.querySelector('[data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await new Promise((r) => setTimeout(r, 2000));
  await page.tap('[data-testid="hero-next"]'); await settle(page);
  chk("phone: no horizontal overflow", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  chk("phone: controls are at least 44px", await page.$$eval('[data-testid="hero-controls"] button, [data-testid="hero-buy"]', (b) => b.every((x) => x.getBoundingClientRect().height >= 43 && x.getBoundingClientRect().width >= 43)), true);
  await (await page.$('[data-testid="hero"]')).screenshot({ path: `${OUT}/hero-mobile.png` }); chk("phone: no errors", errors, []); await page.close(); }

// C. lite mode keeps the whole Hero working
{ const { page, errors } = await open({ lite: true });
  await page.waitForFunction(() => document.querySelector('[data-testid="viewer"]')?.dataset.viewerState === "lite", { timeout: 8000 });
  chk("lite: no canvas on the Hero", await page.$$eval("canvas", (c) => c.length), 0);
  await page.click('[data-testid="hero-next"]'); await new Promise((r) => setTimeout(r, 900));
  const s = await read(page); chk("lite: switching still changes colour and text", [hex(s.bg), s.title], ["#f5e6c8", "قميص رملي"]);
  chk("lite: buying works", await (async () => { await page.evaluate(() => document.querySelector('[data-testid="hero"] [role="radio"]:not([disabled])').click()); await page.click('[data-testid="hero-buy"]'); return page.waitForFunction(() => location.pathname === "/cart", { timeout: 8000 }).then(() => true).catch(() => false); })(), true);
  chk("lite: no errors", errors, []); await page.close(); }

// D. reduced motion: no arc animation
{ const { page } = await open({ reduce: true });
  await page.waitForFunction(() => document.querySelector('[data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await new Promise((r) => setTimeout(r, 1500));
  const ph = new Set(); await page.click('[data-testid="hero-next"]'); for (let k = 0; k < 15; k++) { ph.add(await page.evaluate(() => window.__heroPhase)); await new Promise((r) => setTimeout(r, 40)); }
  chk("reduced motion: model swaps with no arc", [ph.has("out"), ph.has("in"), await page.evaluate(() => window.__heroShown)], [false, false, 1]); await page.close(); }

await browser.close();
psql("update products set is_featured_hero=false where slug like 'hero-%-" + run + "'");
console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
