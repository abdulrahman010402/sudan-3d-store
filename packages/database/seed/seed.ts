import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../../core/src/modules/iam/password";
import { normalizeSudanPhone } from "../../shared/src/validators";
import { STATES, EXTRA_CITIES, ATBARA_STATE, ATBARA_CITY, ATBARA_NEIGHBORHOODS, PLACEHOLDER_FEES } from "./sudan-states";
import { PHONES } from "./phones";

// dotenv looks in cwd; also try the repo root .env.
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const prisma = new PrismaClient();

async function seedVendorAndOwner() {
  const vendor = await prisma.vendor.upsert({
    where: { slug: "main-store" },
    update: {},
    create: { name: "المتجر الرئيسي", slug: "main-store", isDefault: true },
  });
  const phone = normalizeSudanPhone(process.env.SEED_OWNER_PHONE ?? "+249900000000");
  if (!phone) throw new Error("SEED_OWNER_PHONE is not a valid Sudan number");
  const password = process.env.SEED_OWNER_PASSWORD ?? "ChangeMe!12345";
  await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { fullName: "المالك", phone, role: "SUPER_ADMIN", vendorId: vendor.id, passwordHash: await hashPassword(password) },
  });
  // Dev staff, one per role, so RBAC can be tried. Same password as the owner. Skip with SEED_DEV_STAFF=false.
  if (process.env.SEED_DEV_STAFF !== "false") {
    const staff = [["+249900000001", "مدقق المدفوعات", "VERIFIER"], ["+249900000002", "مسؤول الشحن", "DISPATCHER"], ["+249900000003", "مدير المحتوى", "CONTENT_MGR"]] as const;
    for (const [ph, name, role] of staff) {
      await prisma.user.upsert({ where: { phone: ph }, update: {}, create: { fullName: name, phone: ph, role, vendorId: vendor.id, passwordHash: await hashPassword(password) } });
    }
  }
  return phone;
}

async function seedCategories() {
  type Node = { slug: string; ar: string; en: string; mode?: "HANG_RAIL" | "BAG_RAIL" | "ORBIT" | "LAB_360" | "GRID"; children?: Node[] };
  const tree: Node[] = [
    { slug: "apparel", ar: "ملابس", en: "Apparel", mode: "HANG_RAIL", children: [
      { slug: "men", ar: "رجالي", en: "Men", children: [
        { slug: "men-tshirts", ar: "تيشيرتات", en: "T-shirts" }, { slug: "men-hoodies", ar: "هوديز", en: "Hoodies" } ] },
      { slug: "women", ar: "نسائي", en: "Women" },
      { slug: "kids", ar: "أطفال", en: "Kids" },
    ] },
    { slug: "fashion-accessories", ar: "إكسسوارات ملابس", en: "Fashion accessories", mode: "BAG_RAIL" },
    { slug: "phone-accessories", ar: "إكسسوارات هواتف", en: "Phone accessories", mode: "LAB_360", children: [
      { slug: "cases", ar: "أغطية", en: "Cases" }, { slug: "screen-protectors", ar: "لواصق شاشة", en: "Screen protectors" },
      { slug: "chargers", ar: "شواحن", en: "Chargers" }, { slug: "earphones", ar: "سماعات", en: "Earphones" },
      { slug: "stands", ar: "حوامل", en: "Stands" } ] },
  ];
  const walk = async (nodes: Node[], parentId: string | null) => {
    for (const n of nodes) {
      const row = await prisma.category.upsert({
        where: { slug: n.slug }, update: {},
        create: { slug: n.slug, nameAr: n.ar, nameEn: n.en, parentId, displayMode: n.mode ?? "GRID" },
      });
      if (n.children) await walk(n.children, row.id);
    }
  };
  await walk(tree, null);
}

async function seedZones() {
  const zone = (stateNameAr: string, cityNameAr: string, neighborhoodAr: string, a: boolean) => ({
    stateNameAr, cityNameAr, neighborhoodAr,
    zoneType: a ? ("ZONE_A_ATBARA_LOCAL" as const) : ("ZONE_B_INTERCITY" as const),
    codAllowed: a,
    shippingFeeSdg: a ? PLACEHOLDER_FEES.zoneA : PLACEHOLDER_FEES.zoneB,
    estimatedDays: a ? "نفس اليوم أو 24 ساعة" : "2-5 أيام",
  });
  const rows = [
    ...ATBARA_NEIGHBORHOODS.map((n) => zone(ATBARA_STATE, ATBARA_CITY, n, true)),
    ...STATES.map((s) => zone(s.state, s.capital, "", false)),
    ...EXTRA_CITIES.map((c) => zone(c.state, c.city, "", false)),
  ];
  for (const r of rows) {
    await prisma.shippingZone.upsert({
      where: { stateNameAr_cityNameAr_neighborhoodAr: { stateNameAr: r.stateNameAr, cityNameAr: r.cityNameAr, neighborhoodAr: r.neighborhoodAr } },
      update: {}, create: r,
    });
  }
  return rows.length;
}

async function seedPhones() {
  let n = 0;
  for (const b of PHONES) {
    const brand = await prisma.phoneBrand.upsert({ where: { name: b.brand }, update: {}, create: { name: b.brand } });
    for (const mo of b.models) {
      await prisma.phoneModel.upsert({
        where: { brandId_modelName: { brandId: brand.id, modelName: mo.name } }, update: {},
        create: { brandId: brand.id, modelName: mo.name, chargingPort: mo.port, supportsMagsafe: mo.magsafe ?? false },
      });
      n++;
    }
  }
  return n;
}


/** Demo catalog so the storefront and tests have data. Prices are placeholders in SDG. Skip with SEED_DEMO=false. */
async function seedDemoProducts() {
  const vendor = await prisma.vendor.findFirstOrThrow({ where: { isDefault: true } });
  const cat = async (slug: string) => (await prisma.category.findUniqueOrThrow({ where: { slug } })).id;
  const model = async (brand: string, name: string) =>
    (await prisma.phoneModel.findFirstOrThrow({ where: { modelName: name, brand: { name: brand } } })).id;
  const usbc = (await prisma.phoneModel.findMany({ where: { chargingPort: "USB-C" }, select: { id: true } })).map((m) => m.id);

  type V = { sku: string; size?: string; colorName?: string; colorHex?: string; stock: number; models?: number[]; price?: number };
  const make = async (p: { slug: string; cat: string; titleAr: string; titleEn: string; type: "APPAREL" | "FASHION_ACC" | "PHONE_ACC"; price: number; bg?: string; attrs: object; variants: V[]; featured?: boolean }) => {
    const product = await prisma.product.upsert({
      where: { slug: p.slug }, update: {},
      create: { slug: p.slug, vendorId: vendor.id, categoryId: await cat(p.cat), titleAr: p.titleAr, titleEn: p.titleEn,
        productType: p.type, basePriceSdg: p.price, heroBgHex: p.bg, dynamicAttributes: p.attrs, isFeaturedHero: p.featured ?? false },
    });
    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku }, update: {},
        create: { sku: v.sku, productId: product.id, size: v.size, colorName: v.colorName, colorHex: v.colorHex, stockQty: v.stock, priceOverrideSdg: v.price },
      });
      for (const m of v.models ?? []) {
        await prisma.variantPhoneModel.upsert({
          where: { variantId_phoneModelId: { variantId: variant.id, phoneModelId: m } }, update: {},
          create: { variantId: variant.id, phoneModelId: m },
        });
      }
    }
  };

  const i15 = await model("Apple", "iPhone 15"), i15pm = await model("Apple", "iPhone 15 Pro Max");
  const s24 = await model("Samsung", "Galaxy S24"), a15 = await model("Samsung", "Galaxy A15");
  const rn13 = await model("Xiaomi", "Redmi Note 13");

  await make({ slug: "oversized-hoodie-black", cat: "men-hoodies", titleAr: "هودي أوفرسايز أسود", titleEn: "Oversized Hoodie Black", type: "APPAREL", price: 45000, bg: "#111111", featured: true,
    attrs: { material: "قطن 100% (320 GSM Heavyweight)", fit: "Oversized", season: "خريفي / شتوي" },
    variants: ["M", "L", "XL"].map((size, i) => ({ sku: `HOOD-BLK-${size}`, size, colorName: "أسود", colorHex: "#111111", stock: 10 - i * 3 })) });
  await make({ slug: "basic-tshirt-white", cat: "men-tshirts", titleAr: "تيشيرت أبيض بيسك", titleEn: "Basic T-shirt White", type: "APPAREL", price: 18000, bg: "#f4f4f4",
    attrs: { material: "قطن 100%", fit: "Regular" },
    variants: ["S", "M", "L"].map((size) => ({ sku: `TEE-WHT-${size}`, size, colorName: "أبيض", colorHex: "#ffffff", stock: 15 })) });
  await make({ slug: "shockproof-case-iphone-15", cat: "cases", titleAr: "غطاء مقاوم للصدمات لآيفون 15", titleEn: "Shockproof Case iPhone 15 series", type: "PHONE_ACC", price: 9000, bg: "#1d4ed8",
    attrs: { accessory_subtype: "shockproof_case", material: "بولي كربونات + سيليكون مطفي (Matte TPU)", magsafe_compatible: true, raised_camera_lip_mm: 1.8 },
    variants: [{ sku: "CASE-I15-BLK", colorName: "أسود", colorHex: "#000000", stock: 20, models: [i15, i15pm] }] });
  await make({ slug: "shockproof-case-galaxy-s24", cat: "cases", titleAr: "غطاء مقاوم للصدمات لجالكسي S24", titleEn: "Shockproof Case Galaxy S24", type: "PHONE_ACC", price: 8000,
    attrs: { accessory_subtype: "shockproof_case", material: "Matte TPU", magsafe_compatible: false },
    variants: [{ sku: "CASE-S24-CLR", colorName: "شفاف", colorHex: "#e5e7eb", stock: 12, models: [s24] }] });
  await make({ slug: "tempered-glass-redmi-note-13", cat: "screen-protectors", titleAr: "لاصق حماية زجاجي ريدمي نوت 13", titleEn: "Tempered Glass Redmi Note 13", type: "PHONE_ACC", price: 3000,
    attrs: { accessory_subtype: "screen_protector" },
    variants: [{ sku: "GLASS-RN13", stock: 30, models: [rn13] }] });
  await make({ slug: "fast-charger-usb-c-33w", cat: "chargers", titleAr: "شاحن سريع 33 واط USB-C", titleEn: "33W USB-C Fast Charger", type: "PHONE_ACC", price: 12000,
    attrs: { accessory_subtype: "charger", connector: "USB-C", watts: 33 },
    variants: [{ sku: "CHG-33W-USBC", stock: 25, models: usbc }] });
  await make({ slug: "bluetooth-earbuds", cat: "earphones", titleAr: "سماعات بلوتوث لاسلكية", titleEn: "Wireless Bluetooth Earbuds", type: "PHONE_ACC", price: 15000,
    attrs: { accessory_subtype: "earphones" },
    variants: [{ sku: "EAR-BT-BLK", colorName: "أسود", stock: 18 }, { sku: "EAR-BT-WHT", colorName: "أبيض", stock: 0 }] });
}

/** PLACEHOLDER store accounts. The owner replaces these in the dashboard before launch; placeholders are hidden from customers in production. */
async function seedPaymentAccounts() {
  const rows = [
    ["BANKAK", "بنكك (بنك الخرطوم)", 1], ["OCASH", "أوكاش", 2], ["FAWRY", "فوري", 3], ["BRAVO", "برافو", 4],
  ] as const;
  for (const [provider, displayNameAr, sortOrder] of rows) {
    await prisma.paymentAccount.upsert({
      where: { provider }, update: {},
      create: { provider, displayNameAr, sortOrder, accountName: "PLACEHOLDER - اسم صاحب الحساب", accountNumber: "PLACEHOLDER-0000",
        instructionsAr: "حوّل المبلغ الكامل (الطلب + الشحن) ثم ارفع صورة الإشعار ورقم العملية.", isPlaceholder: true },
    });
  }
}

async function main() {
  const owner = await seedVendorAndOwner();
  await seedCategories();
  await seedPaymentAccounts();
  const zones = await seedZones();
  const models = await seedPhones();
  if (process.env.SEED_DEMO !== "false") await seedDemoProducts();
  console.log(`Seed OK: owner ${owner}, ${zones} shipping zones, ${PHONES.length} brands, ${models} models`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
