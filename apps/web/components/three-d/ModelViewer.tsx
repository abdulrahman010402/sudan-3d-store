"use client";
import dynamic from "next/dynamic";
import { SceneCanvas } from "./SceneCanvas";

const ViewerScene = dynamic(() => import("./ViewerScene"), { ssr: false });
export type ViewerAsset = { glbUrl?: string | null; posterUrl?: string | null; camera?: { position?: [number, number, number]; fov?: number; light?: number } };

/** Free 360 rotation with drag, pinch/scroll zoom (limited), and a slow auto spin until the visitor touches it. */
export function ModelViewer({ id, title, bg, productType, asset, height, modal }: { id: string; title: string; bg: string; productType: string; asset?: ViewerAsset | null; height?: number; modal?: boolean }) {
  const dark = bg < "#888888";
  return (
    <SceneCanvas id={id} title={title} bg={bg} fg={dark ? "#ffffff" : "#111111"} posterUrl={asset?.posterUrl} height={height} modal={modal} camera={asset?.camera}>
      <ViewerScene glbUrl={asset?.glbUrl} productType={productType} dark={dark} light={asset?.camera?.light} />
    </SceneCanvas>
  );
}
