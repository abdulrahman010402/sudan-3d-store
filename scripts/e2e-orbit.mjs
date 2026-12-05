// Headless Chrome check of the Orbit Carousel + Drag the Wheel. BASE=http://localhost:3100 node scripts/e2e-orbit.mjs
import puppeteer from "puppeteer-core"; import fs from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3100", OUT = process.env.OUT ?? "/tmp/e2eorbit"; fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "+249900000003", password: "ChangeMe!12345" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const api = (p, m = "GET", b) => fetch(BASE + p, { method: m, headers: { cookie, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
const run = String(Date.now()).slice(-8);
for (let k = 0; k < 3; k++) { const r = await (await api("/api/v1/admin/products", "POST", { slug: `orb-${k}-${run}`, categorySlug: "men-tshirts", titleAr: `حذاء ${k}`, productType: "FASHION_ACC", basePriceSdg: 20000 + k, heroBgHex: "#222222", dynamicAttributes: { accessory_subtype: "shoes" } })).json();
  for (const [s, st] of [["40", 3], ["41", 0], ["42", 2]]) await api(`/api/v1/admin/products/${r.id}/variants`, "POST", { sku: `O${k}${s}${run}`, size: s, stockQty: st }); }
const home = await (await fetch(`${BASE}/api/v1/storefront/home`)).json();
chk("API: orbit items returned (<= 8, with sizes)", [home.orbit.length >= 3, home.orbit.length <= 8, home.orbit[0].options.length >= 1], [true, true, true]);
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const S = '[data-testid="orbit"]';
const T = (page, id) => page.$eval(`${S} [data-testid="${id}"]`, (e) => e.innerText.trim());
{ const { page, errors, bad } = await open(); await page.$eval(S, (e) => e.scrollIntoView()); 
  await page.waitForFunction(() => document.querySelector('[data-testid="orbit"] [data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await sleep(1500);
  chk("one canvas for all products in the orbit", await page.evaluate(() => [document.querySelectorAll('[data-testid="orbit"] canvas').length, window.__three.active <= 2]), [1, true]);
  await page.click(`${S} [data-testid="orbit-pause"]`); await sleep(300);
  chk("pause button state", await page.$eval(`${S} [data-testid="orbit-pause"]`, (e) => e.getAttribute("aria-pressed")), "true");
  const t0 = await T(page, "orbit-title"); const w = await (await page.$(`${S} [data-testid="orbit-wheel"]`)).boundingBox();
  await page.mouse.move(w.x + w.width / 2, w.y + 20); await page.mouse.down(); await page.mouse.move(w.x + w.width / 2 - w.width / 4, w.y + 20, { steps: 8 }); await page.mouse.up(); await sleep(700);
  const t1 = await T(page, "orbit-title"); chk("dragging the wheel changes the front product", t0 !== t1, true);
  const want = await page.$eval(`${S} [data-testid="orbit-progress"]`, (e) => parseInt(e.innerText) - 1); await page.waitForFunction((k) => window.__orbitIndex === k, { timeout: 5000 }, want).catch(() => {});
  chk("ring scene follows the wheel", await page.evaluate(() => window.__orbitIndex), want);
  await page.mouse.move(w.x + 10, w.y + 20); await page.mouse.down(); await page.mouse.move(w.x + 10 + w.width / 4, w.y + 20, { steps: 8 }); await page.mouse.up(); await sleep(500);
  await sleep(400); chk("drag the other way goes back", await T(page, "orbit-title") !== t1, true);
  const p1 = await T(page, "orbit-progress"); await page.focus(`${S} [data-testid="orbit-wheel"]`); await page.keyboard.press("ArrowLeft"); await sleep(300); chk("keyboard moves the wheel", await T(page, "orbit-progress") !== p1, true);
  await page.click(`${S} [data-testid="orbit-pause"]`); const q0 = await T(page, "orbit-progress"); await sleep(3500); chk("resume: ring turns by itself", await T(page, "orbit-progress") !== q0, true);
  await page.click(`${S} [data-testid="orbit-pause"]`);
  await page.focus(`${S} [data-testid="orbit-wheel"]`); for (let k = 0; k < 10 && !((await T(page, "orbit-title")).startsWith("حذاء") && (await page.$$(`${S} [role="radio"]`)).length); k++) { await page.keyboard.press("ArrowLeft"); await sleep(150); }
  chk("shoe sizes shown, out-of-stock disabled", await page.$$eval(`${S} [role="radio"]`, (r) => r.map((x) => [x.innerText, x.disabled])), [["40", false], ["41", true], ["42", false]]);
  await page.click(`${S} [data-testid="orbit-buy"]`); chk("add without size asks for size", await T(page, "orbit-msg"), "اختر المقاس أو الخيار أولاً");
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="orbit"] [role="radio"]')].find((x) => x.innerText === "42").click()); await page.click(`${S} [data-testid="orbit-buy"]`); await sleep(300);
  chk("size 42 added to cart", await page.evaluate(() => JSON.parse(localStorage.getItem("cart") ?? "[]").length), 1);
  chk("details link goes to the product", (await page.$eval(`${S} [data-testid="orbit-details"]`, (a) => a.getAttribute("href"))).startsWith("/products/"), true);
  await page.screenshot({ path: `${OUT}/orbit.png`, clip: await page.$eval(S, (e) => { const r = e.getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: 1100, height: r.height }; }), captureBeyondViewport: true });
  chk("no errors / 4xx-5xx", [errors, bad], [[], []]); await page.close(); }
{ const { page, errors } = await open({ mobile: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(1500);
  chk("phone: no horizontal overflow", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  chk("phone: buttons >= 44px", await page.$$eval(`${S} button`, (b) => b.every((x) => x.getBoundingClientRect().height >= 43)), true);
  const t0 = await T(page, "orbit-title"); const w = await (await page.$(`${S} [data-testid="orbit-wheel"]`)).boundingBox();
  const cdp = await page.createCDPSession(); const x = w.x + w.width * 0.7, y = w.y + 20;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - i * 20, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(600);
  chk("phone: touch drag on the wheel turns the ring and the page does not scroll sideways", [await T(page, "orbit-title") !== t0, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)], [true, true]);
  await page.screenshot({ path: `${OUT}/orbit-mobile.png` }); chk("phone: no errors", errors, []); await page.close(); }
{ const { page, errors } = await open({ lite: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(1000);
  chk("lite: no canvas in the orbit, poster/colour card shown", await page.evaluate(() => [document.querySelectorAll('[data-testid="orbit"] canvas').length, !!document.querySelector('[data-testid="orbit"] [data-testid="lite-fallback"]')]), [0, true]);
  await page.click(`${S} [data-testid="orbit-pause"]`); const t0 = await T(page, "orbit-title"); const w = await (await page.$(`${S} [data-testid="orbit-wheel"]`)).boundingBox();
  await page.mouse.move(w.x + w.width / 2, w.y + 20); await page.mouse.down(); await page.mouse.move(w.x + w.width / 4, w.y + 20, { steps: 6 }); await page.mouse.up(); await sleep(300);
  chk("lite: wheel still changes the product", await T(page, "orbit-title") !== t0, true); chk("lite: no errors", errors, []); await page.close(); }
{ const { page } = await open({ reduce: true }); await page.$eval(S, (e) => e.scrollIntoView()); const a = await T(page, "orbit-progress"); await sleep(2500);
  chk("reduced motion: starts paused, no auto-turn", [await page.$eval(`${S} [data-testid="orbit-pause"]`, (e) => e.getAttribute("aria-pressed")), await T(page, "orbit-progress") === a], ["true", true]); await page.close(); }
await browser.close(); console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
