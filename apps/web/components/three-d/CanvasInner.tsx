"use client";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { noteCreated, noteDisposed } from "./contextBudget";

/** Frees the GPU context when the viewer leaves, so navigating between pages never leaks WebGL contexts. */
function Cleanup({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  const lostHandler = useRef(onLost);
  lostHandler.current = onLost;
  useEffect(() => {
    noteCreated();
    const el = gl.domElement;
    const lost = (e: Event) => { e.preventDefault(); lostHandler.current(); };
    el.addEventListener("webglcontextlost", lost);
    return () => { el.removeEventListener("webglcontextlost", lost); gl.dispose(); gl.forceContextLoss(); noteDisposed(); };
  }, [gl]);
  return null;
}

export default function CanvasInner({ children, camera, onLost }: { children: ReactNode; camera: { position: [number, number, number]; fov: number }; onLost: () => void }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={camera} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} style={{ touchAction: "pan-y" }}>
      <Cleanup onLost={onLost} />
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}
