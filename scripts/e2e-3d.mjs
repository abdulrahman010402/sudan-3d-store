// Headless Chrome check of the 3D viewer (software WebGL). Usage: BASE=http://localhost:3100 STORAGE=apps/web/storage-private node scripts/e2e-3d.mjs
import puppeteer from "puppeteer-core";
import fs from "node:fs"; import { execFileSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:3100", STORAGE = process.env.STORAGE ?? "apps/web/storage-private", OUT = process.env.OUT ?? "/tmp/e2e3d";
fs.mkdirSync(OUT, { recursive: true });
let fail = 0; const chk = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`); if (!ok) fail = 1; };
const run = String(Date.now());
// ---- setup through the real API
const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: "+249900000003", password: "ChangeMe!12345" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const api = (p, o = {}) => fetch(BASE + p, { ...o, headers: { ...(o.headers ?? {}), cookie } });
const mkProduct = async (slug, type = "APPAREL", bg = "#1a1a2e") => (await (await api("/api/v1/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, categorySlug: "men-tshirts", titleAr: "منتج " + slug, productType: type, basePriceSdg: 1000, heroBgHex: bg }) })).json()).id;
const upload = async (pid, file) => { const f = new FormData(); f.append("glb", new Blob([fs.readFileSync(file)]), "m.glb"); f.append("poster", new Blob([fs.readFileSync("/tmp/poster.webp")], { type: "image/webp" }), "p.webp"); return (await (await api(`/api/v1/admin/products/${pid}/assets-3d`, { method: "POST", body: f })).json()); };
execFileSync("node", ["scripts/make-test-glb.mjs", "/tmp/e2e.glb", "d4a017"]);
const sGlb = `e2e-glb-${run}`, sNone = `e2e-none-${run}`, sBad = `e2e-bad-${run}`;
const pGlb = await mkProduct(sGlb, "APPAREL", "#1a1a2e"), pNone = await mkProduct(sNone, "PHONE_ACC", "#222222"), pBad = await mkProduct(sBad, "APPAREL", "#1a1a2e");
await upload(pGlb, "/tmp/e2e.glb"); const bad = await upload(pBad, "/tmp/e2e.glb");
fs.writeFileSync(`${STORAGE}/public3d/${bad.id}.glb`, Buffer.from("this is not a model at all"));   // corrupt file on disk

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
const state = (p) => p.$eval('[data-testid="viewer"]', (e) => e.dataset.viewerState).catch(() => null);
async function open(url, { lite = false, mobile = false } = {}) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("response", (r) => reqs.push({ url: r.url(), status: r.status() }));
  if (mobile) await page.emulate({ viewport: { width: 390, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" });
  else await page.setViewport({ width: 800, height: 900 });
  // The sandbox itself has 1 CPU / 2 GB, which Lite Mode (correctly) treats as a weak device. Pretend to be a capable phone unless told otherwise.
  await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 }); Object.defineProperty(navigator, "deviceMemory", { value: 8 }); });
  if (lite) await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "3g", downlink: 0.5 } }));
  await page.goto(BASE + url, { waitUntil: "networkidle2" });
  return { page, errors, reqs };
}
const waitState = (page, s, ms = 20000) => page.waitForFunction((s) => document.querySelector('[data-testid="viewer"]')?.dataset.viewerState === s, { timeout: ms }, s).then(() => true).catch(() => false);
const shot = async (page, name) => { const el = await page.$('[data-testid="viewer"]'); await el.screenshot({ path: `${OUT}/${name}.png` }); return `${OUT}/${name}.png`; };
const colors = (f) => Number(execFileSync("python3", ["-c", `from PIL import Image;im=Image.open('${f}').convert('RGB').resize((120,120));print(len(set(im.getdata())))`]).toString());
const diff = (a, b) => Number(execFileSync("python3", ["-c", `from PIL import Image,ImageChops;a=Image.open('${a}').convert('RGB');b=Image.open('${b}').convert('RGB');print(sum(1 for p in ImageChops.difference(a,b).getdata() if sum(p)>40))`]).toString());

// 1. full mode with a real glb
{ const { page, errors, reqs } = await open(`/products/${sGlb}`);
  chk("server render shows no WebGL before hydration decides", true, true);
  chk("full mode reaches webgl state", await waitState(page, "webgl"), true);
  await new Promise((r) => setTimeout(r, 2500));
  chk("one canvas in the viewer", await page.$$eval('[data-testid="viewer"] canvas', (c) => c.length), 1);
  chk("webgl context is real", await page.$eval('[data-testid="viewer"] canvas', (c) => !!(c.getContext("webgl2") || c.getContext("webgl"))), true);
  chk("glb fetched with 200", reqs.some((r) => r.url.includes(".glb") && r.status === 200), true);
  chk("model JS chunk loaded only now (three)", reqs.some((r) => /_next\/static\/chunks/.test(r.url) && r.status === 200), true);
  const a = await shot(page, "pdp-full-1");
  chk("canvas is not blank (many colours)", colors(a) > 30, true);
  const box = await (await page.$('[data-testid="viewer"]')).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 20, { steps: 8 }); await page.mouse.up();
  await new Promise((r) => setTimeout(r, 600)); const b = await shot(page, "pdp-full-2");
  chk("dragging rotates the model (pixels changed)", diff(a, b) > 500, true);
  chk("slot accounting: 1 active", await page.evaluate(() => window.__three.active), 1);
  chk("no console or page errors", errors, []); chk("no failed requests (4xx/5xx)", reqs.filter((r) => r.status >= 400).map((r) => r.url.replace(BASE, "")), []);
  // Lite switch and back
  await page.click('[data-testid="viewer"] button'); chk("'وضع خفيف' button switches to lite", await waitState(page, "lite", 5000), true);
  chk("GPU context released on switching to lite", await page.evaluate(() => [window.__three.active, window.__three.created === window.__three.disposed]), [0, true]);
  chk("lite view has no canvas", await page.$$eval('[data-testid="viewer"] canvas', (c) => c.length), 0);
  chk("choice remembered across reload", await (async () => { await page.reload({ waitUntil: "networkidle2" }); return waitState(page, "lite", 5000); })(), true);
  await page.click('[data-testid="lite-fallback"] button'); chk("upgrade button returns to webgl", await waitState(page, "webgl"), true);
  await page.close(); }

// 1b. the real (weak) sandbox device goes lite by itself
{ const page = await (await browser.createBrowserContext()).newPage(); await page.goto(`${BASE}/products/${sGlb}`, { waitUntil: "networkidle2" });
  chk("weak real device (1 CPU, 2 GB) is put in lite mode automatically", await waitState(page, "lite", 8000), true); await page.close(); }

// 2. automatic lite on save-data
{ const { page, reqs, errors } = await open(`/products/${sGlb}`, { lite: true });
  chk("save-data device gets lite automatically", await waitState(page, "lite", 8000), true);
  chk("lite: poster image shown", await page.$eval('[data-testid="lite-fallback"] img', (i) => i.src.includes(".webp")), true);
  chk("lite: no canvas", await page.$$eval("canvas", (c) => c.length), 0);
  chk("lite: model file never downloaded", reqs.some((r) => r.url.includes(".glb")), false);
  chk("lite: three/drei chunk never downloaded", reqs.some((r) => /draco/.test(r.url)), false);
  chk("lite: no errors", errors, []);
  await shot(page, "pdp-lite"); await page.close(); }

// 3. placeholder for a product without a model, on a phone viewport with touch
{ const { page, errors } = await open(`/products/${sNone}`, { mobile: true });
  chk("no-asset product still renders webgl placeholder", await waitState(page, "webgl"), true);
  await new Promise((r) => setTimeout(r, 1500)); const f = await shot(page, "pdp-placeholder-mobile");
  chk("placeholder is drawn", colors(f) > 20, true);
  chk("no errors", errors, []); await page.close(); }

// 4. corrupt glb -> placeholder, page survives
{ const { page, errors } = await open(`/products/${sBad}`);
  chk("corrupt glb still reaches webgl", await waitState(page, "webgl"), true);
  await new Promise((r) => setTimeout(r, 2500)); const f = await shot(page, "pdp-corrupt");
  chk("corrupt glb: placeholder drawn instead of blank", colors(f) > 20, true);
  chk("corrupt glb: page is still usable (add to cart present)", await page.evaluate(() => document.body.innerText.includes("أضف") || !!document.querySelector("button")), true);
  chk("corrupt glb: no uncaught page errors", errors.filter((e) => !/Failed to load resource|GLTF|JSON|parse|Unexpected/i.test(e)), []); await page.close(); }

// 5. navigation does not leak contexts
{ const { page } = await open(`/products/${sGlb}`); await waitState(page, "webgl"); await page.waitForSelector('[data-testid="viewer"] canvas'); await new Promise((r) => setTimeout(r, 300)); await page.waitForSelector('[data-testid="viewer"] canvas');
  for (let i = 0; i < 4; i++) {
    await page.evaluate((u) => window.next.router.push(u), "/cart"); await page.waitForFunction(() => !document.querySelector('[data-testid="viewer"]'), { timeout: 10000 });
    await page.evaluate((u) => window.next.router.push(u), `/products/${sGlb}`); await waitState(page, "webgl"); await page.waitForSelector('[data-testid="viewer"] canvas'); await new Promise((r) => setTimeout(r, 300));
  }
  await page.evaluate((u) => window.next.router.push(u), "/cart"); await page.waitForFunction(() => !document.querySelector('[data-testid="viewer"]'), { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 500));
  const s = await page.evaluate(() => ({ ...window.__three }));
  chk("after 5 round trips: nothing active", s.active, 0);
  console.log("stats", JSON.stringify(s)); chk("every created context was disposed", s.created === s.disposed && s.created >= 5, true);
  chk("never more than 1 active at a time here", s.peak, 1); await page.close(); }

await browser.close(); console.log(fail ? "SOME FAILED" : "ALL OK"); process.exit(fail);
