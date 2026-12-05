"use client";
import { OrbitControls } from "@react-three/drei";
import { ProductModel } from "./ProductModel";

/** Everything that needs three/drei lives here, so it is downloaded only when WebGL actually starts. */
export default function ViewerScene({ glbUrl, productType, dark, light = 1 }: { glbUrl?: string | null; productType: string; dark: boolean; light?: number }) {
  return (
    <>
      <ambientLight intensity={0.9 * light} />
      <directionalLight position={[3, 4, 5]} intensity={2 * light} />
      <directionalLight position={[-3, -1, -2]} intensity={0.7 * light} />
      <ProductModel glbUrl={glbUrl} productType={productType} color={dark ? "#f5f5f5" : "#333333"} />
      <OrbitControls enablePan={false} minDistance={2} maxDistance={7} autoRotate autoRotateSpeed={1.5} makeDefault />
    </>
  );
}
