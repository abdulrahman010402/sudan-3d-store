"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import type { Group } from "three";
import { ProductModel } from "./ProductModel";

export type HeroSceneItem = { id: string; glbUrl: string | null; productType: string; dark: boolean };
declare global { interface Window { __heroPhase?: string; __heroShown?: number } }
const ease = (t: number) => t * t * (3 - 2 * t);
const OUT = 0.45, IN = 0.55;

/** One shared model slot. Switching sends the old model away on an arc, swaps it, and brings the new one in on the mirrored arc. */
export default function HeroScene({ items, index, reduceMotion }: { items: HeroSceneItem[]; index: number; reduceMotion: boolean }) {
  const [shown, setShown] = useState(index);
  const g = useRef<Group>(null);
  const a = useRef({ phase: "idle" as "idle" | "out" | "in", t: 0, target: index });
  useEffect(() => {
    if (index === shown && a.current.phase === "idle") return;
    if (reduceMotion) { setShown(index); a.current = { phase: "idle", t: 0, target: index }; return; }
    a.current.target = index;
    if (a.current.phase === "idle") a.current = { phase: "out", t: 0, target: index };
  }, [index, shown, reduceMotion]);
  useEffect(() => { // fetch the neighbours while the visitor looks at this one
    for (const k of [1, -1]) { const n = items[(index + k + items.length) % items.length]; if (n?.glbUrl) try { useGLTF.preload(n.glbUrl, "/draco/"); } catch { /* ignore */ } }
  }, [index, items]);
  useFrame((st, dt) => {
    const grp = g.current; if (!grp) return; const s = a.current; dt = Math.min(dt, 0.05);
    if (s.phase === "out") {
      s.t = Math.min(1, s.t + dt / OUT); const e = ease(s.t);
      grp.position.set(e * 3.2, Math.sin(e * Math.PI) * 0.9, -e * 1.5); grp.scale.setScalar(1 - 0.35 * e); grp.rotation.y = e * 1.2;
      if (s.t >= 1) { setShown(s.target); s.phase = "in"; s.t = 0; }
    } else if (s.phase === "in") {
      s.t = Math.min(1, s.t + dt / IN); const u = 1 - ease(s.t);
      grp.position.set(-u * 3.2, Math.sin(u * Math.PI) * 0.9, -u * 1.5); grp.scale.setScalar(1 - 0.35 * u); grp.rotation.y = -u * 1.2;
      if (s.t >= 1) { s.phase = s.target !== shownRef.current ? "out" : "idle"; s.t = 0; }
    } else { grp.position.set(0, Math.sin(st.clock.elapsedTime * 1.2) * 0.07, 0); grp.scale.setScalar(1); grp.rotation.y = 0; }
    window.__heroPhase = s.phase; window.__heroShown = shownRef.current;
  });
  const shownRef = useRef(shown); shownRef.current = shown;
  const it = items[shown]!;
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={2} />
      <directionalLight position={[-3, -1, -2]} intensity={0.7} />
      <group ref={g}><Suspense fallback={null}><ProductModel key={it.id} glbUrl={it.glbUrl} productType={it.productType} color={it.dark ? "#f5f5f5" : "#333333"} /></Suspense></group>
      <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={Math.PI / 3} maxPolarAngle={(Math.PI * 2) / 3} makeDefault />
    </>
  );
}
