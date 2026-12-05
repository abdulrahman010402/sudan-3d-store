"use client";
export function MarkSent({ id }: { id: string }) {
  return <button className="min-h-[44px] rounded-lg border px-4" onClick={async () => { const r = await fetch(`/api/v1/admin/notifications/${id}/sent`, { method: "POST" }); if (r.ok || r.status === 409) window.location.reload(); }}>تم الإرسال</button>;
}
