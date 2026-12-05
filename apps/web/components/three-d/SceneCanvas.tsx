"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { acquireSlot, modalOpen, onSlotsChanged, releaseSlot } from "./contextBudget";
import { LiteFallback } from "./LiteFallback";
import { useDeviceLite } from "./useDeviceLite";

// The 3D bundle (three + fiber) is only downloaded when a viewer is actually about to render.
const CanvasInner = dynamic(() => import("./CanvasInner"), { ssr: false });

export type SceneProps = { id: string; title: string; bg: string; fg: string; posterUrl?: string | null; height?: number; modal?: boolean; camera?: { position?: [number, number, number]; fov?: number } | null; children: ReactNode };

/**
 * One 3D viewer. Renders WebGL only when: the device is not in Lite Mode, the viewer is (nearly) on screen, and a canvas slot is free.
 * Otherwise it shows the poster. Leaving the screen releases the slot and the GPU context.
 */
export function SceneCanvas({ id, title, bg, fg, posterUrl, height = 360, camera, modal = false, children }: SceneProps) {
  const lite = useDeviceLite();
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [granted, setGranted] = useState(false);
  const [lost, setLost] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { const f = () => setBlocked(!modal && modalOpen()); f(); return onSlotsChanged(f); }, [modal]);
  const wantGl = lite.ready && !lite.lite && visible && !lost && !blocked;

  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: "200px" });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!wantGl) { releaseSlot(id); setGranted(false); return; }
    const tryGet = () => setGranted(acquireSlot(id));
    tryGet();
    const off = onSlotsChanged(tryGet);
    return () => { off(); releaseSlot(id); };
  }, [wantGl, id]);
  const onLost = useCallback(() => setLost(true), []);

  const cam = { position: camera?.position ?? ([0, 0.4, 4] as [number, number, number]), fov: camera?.fov ?? 40 };
  return (
    <div ref={box} data-testid="viewer" data-viewer-state={!lite.ready ? "pending" : lite.lite || lost ? "lite" : granted ? "webgl" : "waiting"} className="relative overflow-hidden rounded-2xl" style={{ height, background: bg, transition: "background-color .6s ease" }}>
      {!lite.ready && <LiteFallback title={title} bg={bg} fg={fg} posterUrl={posterUrl} />}
      {lite.ready && (lite.lite || lost) && (
        <LiteFallback title={title} bg={bg} fg={fg} posterUrl={posterUrl} note={lost ? "تعذر تشغيل العرض ثلاثي الأبعاد" : lite.reason === "user" ? "الوضع الخفيف" : "وضع خفيف لتوفير الإنترنت"}
          onUpgrade={lite.reason === "no-webgl" || lost ? undefined : () => { setLost(false); lite.setMode("full"); }} />
      )}
      {lite.ready && !lite.lite && !lost && !granted && <LiteFallback title={title} bg={bg} fg={fg} posterUrl={posterUrl} />}
      {granted && !lite.lite && !lost && (
        <>
          <CanvasInner camera={cam} onLost={onLost}>{children}</CanvasInner>
          <button onClick={() => lite.setMode("lite")} className="absolute start-2 top-2 min-h-[44px] rounded-lg bg-black/60 px-3 text-xs text-white">وضع خفيف</button>
        </>
      )}
    </div>
  );
}
