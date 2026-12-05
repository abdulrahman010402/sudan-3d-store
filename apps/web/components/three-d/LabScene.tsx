"use client";
import { Html, OrbitControls } from "@react-three/drei";
import { useEffect, useRef } from "react";
import type { Color, Material, Mesh, Object3D } from "three";
import { ProductModel } from "./ProductModel";

export type LabHotspot = { id: string; position: [number, number, number]; labelAr: string };
declare global { interface Window { __labReset?: () => void; __labView?: () => number[] } }

/** Dark studio stage: free rotation + limited zoom, numbered 3D hotspots, colour tint for the chosen variant, Reset restores the start view. */
export default function LabScene({ glbUrl, productType, tint, hotspots, active, onPick }: { glbUrl: string | null; productType: string; tint: string | null; hotspots: LabHotspot[]; active: string | null; onPick: (id: string) => void }) {
  const ctl = useRef<{ reset: () => void; object: Object3D } | null>(null), root = useRef<Object3D>(null);
  useEffect(() => { window.__labReset = () => ctl.current?.reset(); window.__labView = () => ctl.current?.object.position.toArray() ?? []; }, []);
  useEffect(() => { // tint every material of the model with the chosen colour variant (stand-in shapes get it directly)
    root.current?.traverse((o) => { const m = (o as Mesh).material as Material & { color?: Color } | undefined; if (m?.color && tint) m.color.set(tint); });
  }, [tint, glbUrl]);
  return (
    <>
      <color attach="background" args={["#0b0b10"]} />
      <ambientLight intensity={0.5} />
      <spotLight position={[3, 5, 4]} intensity={90} angle={0.5} penumbra={0.8} color="#ffe9c4" />
      <directionalLight position={[-4, 1, -3]} intensity={1.2} color="#6f8bff" />
      <group ref={root}><ProductModel glbUrl={glbUrl} productType={productType} color={tint ?? "#d9d9d9"} /></group>
      {hotspots.map((h, i) => (
        <Html key={h.id} position={h.position} center zIndexRange={[10, 0]}>
          <button data-testid="lab-hotspot" aria-label={h.labelAr} aria-pressed={active === h.id} onClick={() => onPick(h.id)}
            className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-sm font-bold shadow ${active === h.id ? "border-white bg-amber-400 text-black" : "border-amber-300 bg-black/70 text-amber-200"}`}>{i + 1}</button>
        </Html>
      ))}
      <OrbitControls ref={ctl as never} makeDefault enablePan={false} minDistance={2} maxDistance={6} enableDamping />
    </>
  );
}
