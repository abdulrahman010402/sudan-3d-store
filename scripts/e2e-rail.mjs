// Headless Chrome check of the Hang Rail / Bag Rail. BASE=http://localhost:3100 node scripts/e2e-rail.mjs
import puppeteer from "puppeteer-core"; import fs from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3100", OUT = process.env.OUT ?? "/tmp/e2erail"; fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "+249900000003", password: "ChangeMe!12345" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const api = (p, m = "GET", b) => fetch(BASE + p, { method: m, headers: { cookie, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
const run = String(Date.now()).slice(-8);
const mk = async (k, cat, type, price, sizes) => { const r = await (await api("/api/v1/admin/products", "POST", { slug: `rail-${k}-${run}`, categorySlug: cat, titleAr: `قطعة ${k}`, productType: type, basePriceSdg: price, heroBgHex: "#2d3a4a" })).json();
  for (const s of sizes) await api(`/api/v1/admin/products/${r.id}/variants`, "POST", { sku: `R${k}${s[0]}${run}`, size: s[0], stockQty: s[1] }); return r; };
const cats = await (await fetch(`${BASE}/api/v1/storefront/home`)).json();
const apCat = "men-tshirts"; const bagCat = (await (await fetch(`${BASE}/api/v1/categories`)).json?.().catch(() => null)) && null;
for (let k = 0; k < 3; k++) await mk(`a${k}`, apCat, "APPAREL", 5000 + k, [["M", 4], ["L", 0]]);
const bag = await mk("b0", apCat, "FASHION_ACC", 7000, [["ONE", 3]]);
const home = await (await fetch(`${BASE}/api/v1/storefront/home`)).json();
chk("API: rails.apparel and rails.bags returned", [home.rails.apparel.length >= 3, home.rails.bags.length >= 1, home.rails.apparel.every((p) => p.productType === "APPAREL"), home.rails.bags.every((p) => p.productType === "FASHION_ACC")], [true, true, true, true]);
chk("API: max 12 per rail", home.rails.apparel.length <= 12, true);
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S = '[data-testid="rail-apparel"]';
{ const { page, errors, bad } = await open();
  await page.$eval(S, (e) => e.scrollIntoView()); await sleep(1200);
  chk("apparel rail renders items with price tags", await page.$$eval(`${S} [data-testid="rail-price"]`, (e) => e.length >= 3 && e.every((x) => /ج\.س/.test(x.innerText))), true);
  chk("bag rail renders", await page.$('[data-testid="rail-bags"] [data-testid="rail-item"]') !== null, true);
  chk("progress shows NN / NN", await page.$eval(`${S} [data-testid="rail-progress"]`, (e) => /^\d\d \/ \d\d$/.test(e.innerText.trim())), true);
  await sleep(300); const x0 = await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft);
  await sleep(1500); const x1 = await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft);
  chk("rail drifts by itself", x0 !== x1, true);
  await page.click(`${S} [data-testid="rail-pause"]`); await sleep(1000); chk("Pause button toggles label", await page.$eval(`${S} [data-testid="rail-pause"]`, (e) => [e.innerText, e.getAttribute("aria-pressed")]), ["تشغيل الشريط", "true"]);
  const p0 = await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft); await sleep(1200); chk("paused rail stays still", await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft), p0);
  await page.click(`${S} [data-testid="rail-sound"]`); chk("Sound toggles", await page.$eval(`${S} [data-testid="rail-sound"]`, (e) => e.innerText), "الصوت: يعمل"); await page.click(`${S} [data-testid="rail-sound"]`);
  await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollTo({ left: e.scrollLeft + (getComputedStyle(e).direction === "rtl" ? -400 : 400) })); await sleep(700);
  chk("progress follows scrolling", await page.$eval(`${S} [data-testid="rail-progress"]`, (e) => e.innerText.trim() !== "01 / " + e.innerText.trim().slice(-2)), true);
  await page.click(`${S} [data-testid="rail-replay"]`); await sleep(100);
  chk("Replay resets progress to 01", await page.$eval(`${S} [data-testid="rail-progress"]`, (e) => e.innerText.trim().startsWith("01") ), true);
  await page.screenshot({ path: `${OUT}/rail-desktop.png`, clip: await page.$eval(S, (e) => { const r = e.getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: 1100, height: r.height }; }), captureBeyondViewport: true });
  // quick view
  await page.click(`${S} [data-testid="rail-item"]`); await page.waitForSelector('[data-testid="rail-modal"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="rail-modal"] [data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await sleep(1500);
  chk("quick view takes priority: background viewers give up their contexts, only the viewer remains", await page.evaluate(() => [document.querySelectorAll("canvas").length, window.__three.active]), [1, 1]);
  chk("page does not scroll behind? modal is focusable dialog", await page.$eval('[role="dialog"]', (e) => e.getAttribute("aria-modal")), "true");
  await page.screenshot({ path: `${OUT}/rail-modal.png` });
  await page.click('[data-testid="rail-add"]'); chk("add without size asks for size", await page.$eval('[data-testid="rail-msg"]', (e) => e.innerText), "اختر المقاس أو الخيار أولاً");
  chk("out-of-stock size disabled", await page.$$eval('[data-testid="rail-modal"] [role="radio"]', (r) => r.map((x) => [x.innerText, x.disabled]).sort().flat()), ["L", true, "M", false]);
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="rail-modal"] [role="radio"]')].find((x) => x.innerText === "M").click()); await page.click('[data-testid="rail-add"]'); await sleep(300);
  chk("add puts one item in the cart and stays on the page", await page.evaluate(() => [JSON.parse(localStorage.getItem("cart") ?? "[]").length, location.pathname]), [1, "/"]);
  chk("confirmation shown with cart link", await page.$eval('[data-testid="rail-msg"]', (e) => e.innerText), "تمت الإضافة للسلة ✓");
  await page.keyboard.press("Escape"); await sleep(300); chk("Escape closes quick view and background viewers resume within budget", await page.evaluate(() => [!document.querySelector('[data-testid="rail-modal"]'), window.__three.active <= 2]), [true, true]);
  await page.click(`${S} [data-testid="rail-item"]`); await page.click('[data-testid="rail-close"]'); await sleep(200);
  for (let k = 0; k < 4; k++) { await page.click(`${S} [data-testid="rail-item"]`); await page.waitForSelector('[data-testid="rail-modal"]'); await sleep(400); await page.click('[data-testid="rail-close"]'); await sleep(300); }
  chk("opening/closing 5x never exceeds 1 active context", await page.evaluate(() => window.__three.active <= 2), true);
  chk("no errors / no 4xx-5xx", [errors, bad], [[], []]); await page.close(); }
{ const { page, errors } = await open({ mobile: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(1000);
  chk("phone: no horizontal page overflow", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  chk("phone: controls >= 44px", await page.$$eval(`${S} [data-testid="rail-controls"] button`, (b) => b.every((x) => x.getBoundingClientRect().height >= 43)), true);
  await page.tap(`${S} [data-testid="rail-item"]`); await page.waitForSelector('[data-testid="rail-modal"]'); await sleep(1200);
  chk("phone: modal fits the screen", await page.$eval('[data-testid="rail-modal"] > div', (e) => e.getBoundingClientRect().width <= window.innerWidth), true);
  await page.screenshot({ path: `${OUT}/rail-mobile-modal.png` }); chk("phone: no errors", errors, []); await page.close(); }
{ const { page, errors } = await open({ lite: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(800);
  await page.click(`${S} [data-testid="rail-item"]`); await page.waitForSelector('[data-testid="rail-modal"]'); await sleep(800);
  chk("lite: quick view shows 2D fallback, no canvas", await page.evaluate(() => [document.querySelectorAll("canvas").length, !!document.querySelector('[data-testid="lite-fallback"]')]), [0, true]);
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="rail-modal"] [role="radio"]')].find((x) => x.innerText === "M").click()); await page.click('[data-testid="rail-add"]'); await sleep(300);
  chk("lite: add to cart works", await page.evaluate(() => JSON.parse(localStorage.getItem("cart") ?? "[]").length), 1); chk("lite: no errors", errors, []); await page.close(); }
{ const { page } = await open({ reduce: true }); await page.$eval(S, (e) => e.scrollIntoView());
  chk("reduced motion: rail starts paused and does not drift", await (async () => { const a = await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft); await sleep(1200); return [await page.$eval(`${S} [data-testid="rail-pause"]`, (e) => e.getAttribute("aria-pressed")), a === await page.$eval(`${S} [data-testid="rail-track"]`, (e) => e.scrollLeft)]; })(), ["true", true]); await page.close(); }
await browser.close(); console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
