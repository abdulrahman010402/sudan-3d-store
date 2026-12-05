import { requirePermission } from "../../../../lib/auth";

export default async function DashboardHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const actor = await requirePermission(null);
  const { denied } = await searchParams;
  return (
    <div className="space-y-2">
      {denied && <p className="rounded bg-amber-100 p-2 text-amber-900" role="alert">ليس لديك صلاحية لهذه الصفحة.</p>}
      <h1 className="text-xl font-bold">أهلاً {actor.fullName}</h1>
      <p className="text-neutral-600">الصفحات المتاحة لك ظاهرة في القائمة حسب دورك.</p>
    </div>
  );
}
