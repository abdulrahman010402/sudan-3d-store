"use client";

/** Lite Mode view: one light image (or a colour card) instead of WebGL. Costs a few KB instead of megabytes. */
export function LiteFallback({ title, bg, fg, posterUrl, note, onUpgrade }: { title: string; bg: string; fg: string; posterUrl?: string | null; note?: string; onUpgrade?: () => void }) {
  return (
    <div data-testid="lite-fallback" className="relative flex h-full w-full items-center justify-center" style={{ background: bg, color: fg }}>
      {posterUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={posterUrl} alt={title} loading="lazy" decoding="async" className="h-full w-full object-contain" />
        : <span className="px-4 text-center text-xl">{title}</span>}
      {note && <span className="absolute start-2 top-2 rounded bg-black/50 px-2 py-1 text-xs text-white">{note}</span>}
      {onUpgrade && <button onClick={onUpgrade} className="absolute bottom-2 end-2 min-h-[44px] rounded-lg bg-black/70 px-3 text-sm text-white">تشغيل العرض ثلاثي الأبعاد</button>}
    </div>
  );
}
