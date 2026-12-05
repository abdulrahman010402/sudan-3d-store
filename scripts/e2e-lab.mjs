// Headless Chrome check of the 360 Lab + hotspots. BASE=http://localhost:3100 node scripts/e2e-lab.mjs
import puppeteer from "puppeteer-core"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:3100", OUT = process.env.OUT ?? "/tmp/e2elab"; fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "+249900000003", password: "ChangeMe!12345" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const api = (p, m = "GET", b, c = cookie) => fetch(BASE + p, { method: m, headers: { cookie: c, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
const run = String(Date.now()).slice(-8), slug = `lab-${run}`;
const p = await (await api("/api/v1/admin/products", "POST", { slug, categorySlug: "phone-accessories", titleAr: `سماعة مختبر ${run}`, productType: "PHONE_ACC", basePriceSdg: 15000, dynamicAttributes: { accessory_subtype: "earphones" } })).json();
const vids = {};
for (const [n, hex] of [["أحمر", "#ff2020"], ["أزرق", "#2040ff"]]) { const v = await (await api(`/api/v1/admin/products/${p.id}/variants`, "POST", { sku: `L${n.length}${hex.slice(1)}${run}`, colorName: n, colorHex: hex, stockQty: 4 })).json(); vids[n] = v.id; }
execFileSync("node", ["scripts/make-test-glb.mjs", "/tmp/lab.glb", "e0e0e0"]);
const f = new FormData(); f.append("glb", new Blob([fs.readFileSync("/tmp/lab.glb")]), "m.glb"); const up = await fetch(`${BASE}/api/v1/admin/products/${p.id}/assets-3d`, { method: "POST", headers: { cookie }, body: f });
chk("glb uploaded", up.status, 201);
const asset = (await (await fetch(`${BASE}/api/v1/products/${slug}/3d`)).json()).assets[0];
const H = [{ position: [0, 0.5, 0.3], labelAr: "حماية الحواف", descriptionAr: "مقاومة للصدمات" }, { position: [0.4, 0, 0.3], labelAr: "منفذ Type-C", descriptionAr: "شحن 65 واط" }, { position: [-0.4, -0.3, 0.3], labelAr: "MagSafe" }];
const put = (b, c) => api(`/api/v1/admin/assets-3d/${asset.id}/hotspots`, "PUT", b, c);
chk("hotspots PUT without login is refused", (await put({ hotspots: H }, "")).status >= 401, true);
chk("13 hotspots rejected", (await put({ hotspots: Array(13).fill(H[0]) })).status, 400);
chk("coordinates out of range rejected", (await put({ hotspots: [{ position: [99, 0, 0], labelAr: "x" }] })).status, 400);
chk("empty label rejected", (await put({ hotspots: [{ position: [0, 0, 0], labelAr: " " }] })).status, 400);
chk("PUT saves 3", [(await put({ hotspots: H })).status, (await (await fetch(`${BASE}/api/v1/products/${slug}/3d`)).json()).assets[0].hotspots.length], [200, 3]);
chk("PUT replaces (not appends)", [(await put({ hotspots: H.slice(0, 2).concat(H[2]) })).status, (await (await fetch(`${BASE}/api/v1/products/${slug}/3d`)).json()).assets[0].hotspots.length], [200, 3]);
const home = await (await fetch(`${BASE}/api/v1/storefront/home`)).json();
chk("home API lab item has hotspots and colours", [home.lab[0].slug, home.lab[0].hotspots.length, home.lab[0].colors.length], [slug, 3, 2]);

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
async function open({ lite = false, mobile = false } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors = [], bad = [];
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("response", (r) => { if (r.status() >= 400) bad.push(r.url().replace(BASE, "")); });
  if (mobile) await page.emulate({ viewport: { width: 390, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" }); else await page.setViewport({ width: 1100, height: 900 });
  await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 }); Object.defineProperty(navigator, "deviceMemory", { value: 8 }); });
  if (lite) await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }));
  await page.goto(BASE + "/", { waitUntil: "networkidle2" }); return { page, errors, bad };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const S = '[data-testid="lab"]';
const mean = (f) => JSON.parse(execFileSync("python3", ["-W", "ignore", "-c", `from PIL import Image;import json;im=Image.open('${f}').convert('RGB');px=[p for p in im.getdata() if sum(p)>150];n=max(1,len(px));print(json.dumps([sum(p[i] for p in px)/n for i in range(3)]))`]).toString());
{ const { page, errors, bad } = await open(); await page.$eval(S, (e) => e.scrollIntoView());
  await page.waitForFunction(() => document.querySelector('[data-testid="lab"] [data-testid="viewer"]')?.dataset.viewerState === "webgl", { timeout: 20000 }); await sleep(2000);
  await page.waitForSelector(`${S} [data-testid="lab-hotspot"]`, { timeout: 20000 }).catch(() => {}); await sleep(500);
  chk("first tab is the newest product", await page.$eval(`${S} [data-testid="lab-tab"]`, (e) => e.getAttribute("aria-selected")), "true");
  chk("3 numbered hotspots drawn on the model", await page.$$eval(`${S} [data-testid="lab-hotspot"]`, (b) => b.map((x) => x.innerText)), ["1", "2", "3"]);
  chk("hotspot buttons are >= 44px", await page.$$eval(`${S} [data-testid="lab-hotspot"]`, (b) => b.every((x) => x.getBoundingClientRect().width >= 43)), true);
  chk("one canvas", await page.$$eval(`${S} canvas`, (c) => c.length), 1);
  await page.$$eval(`${S} [data-testid="lab-hotspot"]`, (b) => b[1].click()); await sleep(200);
  chk("clicking hotspot 2 shows its spec", await page.$eval(`${S} [data-testid="lab-spec"]`, (e) => e.innerText.includes("منفذ Type-C") && e.innerText.includes("شحن 65 واط")), true);
  await page.$$eval(`${S} [data-testid="lab-spec-list"] button`, (b) => b[2].click()); await sleep(200);
  chk("spec list entry 3 selects hotspot 3 (no description is fine)", await page.$eval(`${S} [data-testid="lab-spec"]`, (e) => e.innerText.includes("MagSafe")), true);
  // rotate / zoom / reset
  const v0 = await page.evaluate(() => window.__labView()); const box = await (await page.$(`${S} canvas`)).boundingBox();
  await page.mouse.move(box.x + 200, box.y + 200); await page.mouse.down(); await page.mouse.move(box.x + 400, box.y + 200, { steps: 8 }); await page.mouse.up(); await sleep(900);
  const v1 = await page.evaluate(() => window.__labView()); chk("drag rotates the camera around the product", JSON.stringify(v0) !== JSON.stringify(v1), true);
  await page.mouse.move(box.x + 300, box.y + 200); for (let k = 0; k < 15; k++) await page.mouse.wheel({ deltaY: -400 }); await sleep(800);
  const d = await page.evaluate(() => Math.hypot(...window.__labView())); chk("zoom is limited (distance stays within 2..6)", d >= 1.95 && d <= 6.05, true);
  await page.click(`${S} [data-testid="lab-reset"]`); await sleep(300);
  const v2 = await page.evaluate(() => window.__labView()); chk("Reset returns to the start view", v2.every((x, k) => Math.abs(x - v0[k]) < 0.05), true);
  // colour switch
  const clip = async (n) => { const b = await (await page.$(`${S} canvas`)).boundingBox(); const sy = await page.evaluate(() => scrollY); await page.screenshot({ path: `${OUT}/${n}.png`, clip: { x: b.x, y: b.y + sy, width: b.width, height: b.height }, captureBeyondViewport: true }); return mean(`${OUT}/${n}.png`); };
  await page.$$eval(`${S} [data-testid="lab-color"]`, (b) => b.find((x) => x.innerText.includes("أحمر")).click()); await sleep(900); const red = await clip("lab-red");
  await page.$$eval(`${S} [data-testid="lab-color"]`, (b) => b.find((x) => x.innerText.includes("أزرق")).click()); await sleep(900); const blue = await clip("lab-blue");
  chk("colour switch recolours the 3D model (red variant is redder, blue bluer)", [red[0] > red[2], blue[2] > blue[0]], [true, true]);
  await page.screenshot({ path: `${OUT}/lab.png`, clip: await page.$eval(S, (e) => { const r = e.getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: 1100, height: r.height }; }), captureBeyondViewport: true });
  await page.click(`${S} [data-testid="lab-buy"]`); await sleep(300);
  chk("buy adds the chosen colour variant (blue)", await page.evaluate(() => JSON.parse(localStorage.getItem("cart") ?? "[]").map((c) => c.variantId)), [vids["أزرق"]]);
  chk("no errors / 4xx-5xx", [errors, bad], [[], []]); await page.close(); }
{ const { page } = await open(); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(800);
  await page.click(`${S} [data-testid="lab-buy"]`); chk("buy without a colour asks to choose", await page.$eval(`${S} [data-testid="lab-msg"]`, (e) => e.innerText), "اختر اللون أو الإصدار أولاً"); await page.close(); }
{ const { page, errors } = await open({ mobile: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(2500);
  chk("phone: no horizontal overflow", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  chk("phone: buttons >= 44px", await page.$$eval(`${S} button`, (b) => b.every((x) => x.getBoundingClientRect().height >= 43)), true);
  await page.screenshot({ path: `${OUT}/lab-mobile.png` }); chk("phone: no errors", errors, []); await page.close(); }
{ const { page, errors } = await open({ lite: true }); await page.$eval(S, (e) => e.scrollIntoView()); await sleep(1000);
  chk("lite: no canvas", await page.$$eval(`${S} canvas`, (c) => c.length), 0);
  await page.$$eval(`${S} [data-testid="lab-spec-list"] button`, (b) => b[0].click()); await sleep(200);
  chk("lite: specs still readable from the list", await page.$eval(`${S} [data-testid="lab-spec"]`, (e) => e.innerText.includes("حماية الحواف") && e.innerText.includes("مقاومة للصدمات")), true);
  chk("lite: no errors", errors, []); await page.close(); }
await browser.close(); console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
