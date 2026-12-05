"use client";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { ProductModel } from "./ProductModel";

export type OrbitSceneItem = { id: string; glbUrl: string | null; productType: string };
declare global { interface Window { __orbitIndex?: number } }
const R = 3.6;

/** One canvas, all products on a ring. `pos` (float, in items) is driven by the wheel; the ring eases toward it. */
export default function OrbitScene({ items, posRef, dark }: { items: OrbitSceneItem[]; posRef: { current: number }; dark: boolean }) {
  const n = items.length, refs = useRef<(Group | null)[]>([]), cur = useRef(posRef.current);
  useFrame((_, dt) => {
    cur.current += (posRef.current - cur.current) * Math.min(1, dt * 8);
    items.forEach((_, k) => {
      const g = refs.current[k]; if (!g) return;
      const th = ((k - cur.current) / n) * Math.PI * 2, c = (Math.cos(th) + 1) / 2, s = 0.3 + 0.7 * c * c;
      g.position.set(Math.sin(th) * R, 0.5 - 0.5 * c, Math.cos(th) * R - R); g.scale.setScalar(s); g.rotation.y = -th * 0.6 + cur.current * 0.0;
    });
    window.__orbitIndex = ((Math.round(cur.current) % n) + n) % n;
  });
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={2} />
      <directionalLight position={[-3, -1, -2]} intensity={0.7} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.1, -R]}><ringGeometry args={[R - 0.05, R + 0.05, 96]} /><meshBasicMaterial color={dark ? "#ffffff" : "#000000"} transparent opacity={0.25} /></mesh>
      {items.map((it, k) => <group key={it.id} ref={(el) => { refs.current[k] = el; }}><ProductModel glbUrl={it.glbUrl} productType={it.productType} color={dark ? "#f5f5f5" : "#333333"} /></group>)}
    </>
  );
}
