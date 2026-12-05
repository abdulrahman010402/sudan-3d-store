import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "متجر السودان", description: "متجر إلكتروني تفاعلي" };

// RTL by default (NFR Usability); an LTR/English switch arrives with the storefront in Phase 1 step 2.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-neutral-50 text-neutral-900">{children}</body>
    </html>
  );
}
