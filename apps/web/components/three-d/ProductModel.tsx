"use client";
import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, Group, Vector3, type Object3D } from "three";

const DRACO_PATH = "/draco/"; // self-hosted: the default CDN decoder is slow or blocked on Sudanese networks

/** Stand-in shapes so a product without a .glb (or with a broken one) still shows something to rotate. */
export function Placeholder({ type, color }: { type: string; color: string }) {
  if (type === "PHONE_ACC") return <mesh><boxGeometry args={[0.9, 1.8, 0.12]} /><meshStandardMaterial color={color} roughness={0.4} metalness={0.3} /></mesh>;
  if (type === "FASHION_ACC") return <mesh><torusKnotGeometry args={[0.6, 0.2, 128, 16]} /><meshStandardMaterial color={color} roughness={0.3} metalness={0.6} /></mesh>;
  return (
    <group>
      <mesh><boxGeometry args={[1.3, 1.6, 0.45]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
      <mesh position={[-0.95, 0.5, 0]} rotation={[0, 0, 0.5]}><boxGeometry args={[0.7, 0.35, 0.4]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
      <mesh position={[0.95, 0.5, 0]} rotation={[0, 0, -0.5]}><boxGeometry args={[0.7, 0.35, 0.4]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
    </group>
  );
}

function Glb({ url }: { url: string }) {
  const { scene } = useGLTF(url, DRACO_PATH);
  const fitted = useMemo(() => {
    const root = scene.clone(true) as Object3D;
    const box = new Box3().setFromObject(root), size = box.getSize(new Vector3()), center = box.getCenter(new Vector3());
    const k = 1.7 / Math.max(size.x, size.y, size.z, 0.0001); // every model fits the same 1.7 unit box
    root.position.sub(center); const g = new Group(); g.add(root); g.scale.setScalar(k);
    return g;
  }, [scene]);
  return <primitive object={fitted} />;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn("3D model failed to load, showing placeholder", e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function ProductModel({ glbUrl, productType, color }: { glbUrl?: string | null; productType: string; color: string }) {
  const ph = <Placeholder type={productType} color={color} />;
  if (!glbUrl) return ph;
  return <Boundary fallback={ph}><Suspense fallback={ph}><Glb url={glbUrl} /></Suspense></Boundary>;
}
