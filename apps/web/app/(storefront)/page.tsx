import Link from "next/link";
import { prisma } from "@store/database";
import { Hero } from "../../components/three-d/Hero";
import { TryTheLook } from "../../components/three-d/TryTheLook";
import { Lab360 } from "../../components/three-d/Lab360";
import { Orbit } from "../../components/three-d/Orbit";
import { HangRail } from "../../components/three-d/HangRail";
import { getHeroItems, getRailItems, getOrbitItems, getLabItems, getLookItems } from "../../lib/hero";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [heroes, apparel, bags, orbit, lab, looks, cats, latest] = await Promise.all([
    getHeroItems(), getRailItems("apparel"), getRailItems("bags"), getOrbitItems(), getLabItems(), getLookItems(),
    prisma.category.findMany({ where: { parentId: null }, orderBy: { nameAr: "asc" } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  return (
    <>
    {heroes.length > 0 && <Hero items={heroes} />}
    {looks.length > 0 && <TryTheLook looks={looks} />}
    {apparel.length > 0 && <HangRail kind="apparel" items={apparel} />}
    {bags.length > 0 && <HangRail kind="bags" items={bags} />}
    {orbit.length > 0 && <Orbit items={orbit} />}
    {lab.length > 0 && <Lab360 items={lab} />}
    <main className="mx-auto max-w-4xl space-y-6 p-4">
      <h1 className="text-3xl font-bold">متجر السودان</h1>
      <nav className="flex flex-wrap gap-2">
        {cats.map((c) => (
          <Link key={c.id} className="flex min-h-[44px] items-center rounded-lg border bg-white px-4"
            href={c.slug === "phone-accessories" ? "/phone-accessories" : `/#${c.slug}`}>{c.nameAr}</Link>
        ))}
        <Link className="flex min-h-[44px] items-center rounded-lg border bg-white px-4" href="/cart">السلة</Link>
      </nav>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {latest.map((p) => (
          <li key={p.id} className="rounded-xl border bg-white p-3">
            <Link className="block min-h-[44px]" href={`/products/${p.slug}`}>{p.titleAr}</Link>
            <div className="text-sm text-neutral-600">{Number(p.basePriceSdg).toLocaleString("ar-SD")} ج.س</div>
          </li>
        ))}
      </ul>
    </main>
    </>
  );
}
