"use client";
import { Html, OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { ProductModel } from "../three-d/ProductModel";

export type StudioSpot = { key: string; position: [number, number, number] };
declare global { interface Window { __studioCam?: () => { position: [number, number, number]; fov: number } } }
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Admin preview: the same normalised model space the storefront uses, so a point placed here lands on the same spot in the Lab. */
export default function StudioScene({ camera: camProp, glbUrl, productType, bg, light, spots, active, placing, onPlace, onPick }: {
  camera: { position: [number, number, number]; fov: number }; glbUrl: string | null; productType: string; bg: string; light: number; spots: StudioSpot[]; active: string | null; placing: boolean;
  onPlace: (p: [number, number, number]) => void; onPick: (key: string) => void;
}) {
  const cam = useThree((s) => s.camera);
  useEffect(() => { window.__studioCam = () => ({ position: [r3(cam.position.x), r3(cam.position.y), r3(cam.position.z)], fov: (cam as { fov?: number }).fov ?? 40 }); }, [cam]);
  // The Canvas never remounts (drei Html unmount bug), so saved/default camera changes are applied here.
  const camKey = JSON.stringify(camProp);
  useEffect(() => { const c = JSON.parse(camKey) as { position: [number, number, number]; fov: number }; cam.position.set(...c.position); (cam as { fov?: number }).fov = c.fov; (cam as { updateProjectionMatrix?: () => void }).updateProjectionMatrix?.(); }, [camKey, cam]);
  return (
    <>
      <color attach="background" args={[bg]} />
      <ambientLight intensity={0.9 * light} /><directionalLight position={[3, 4, 5]} intensity={2 * light} /><directionalLight position={[-3, -1, -2]} intensity={0.7 * light} />
      <group onClick={(e: ThreeEvent<MouseEvent>) => { if (!placing) return; e.stopPropagation(); onPlace([r3(e.point.x), r3(e.point.y), r3(e.point.z)]); }}>
        <ProductModel glbUrl={glbUrl} productType={productType} color="#d9d9d9" />
      </group>
      {spots.map((h, i) => (
        <Html key={h.key} position={h.position} center zIndexRange={[10, 0]}>
          <button data-testid="studio-marker" aria-label={`نقطة ${i + 1}`} onClick={() => onPick(h.key)}
            className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-sm font-bold ${active === h.key ? "border-white bg-amber-400 text-black" : "border-amber-300 bg-black/70 text-amber-200"}`}>{i + 1}</button>
        </Html>
      ))}
      <OrbitControls makeDefault enablePan={false} minDistance={1.5} maxDistance={8} />
    </>
  );
}
