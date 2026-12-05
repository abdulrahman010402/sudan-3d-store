"use client";
export function LogoutButton() {
  return (
    <button className="min-h-[44px] rounded-lg border px-3" onClick={async () => { await fetch("/api/v1/auth/logout", { method: "POST" }); window.location.href = "/dashboard/login"; }}>
      خروج
    </button>
  );
}
