"use client";
import { useCallback, useEffect, useState } from "react";
import { decideLite, type DeviceSignals } from "@store/shared";

type Mode = "auto" | "lite" | "full";
const KEY = "viewer-mode";
let webglCache: boolean | undefined;

function hasWebGL(): boolean {
  if (webglCache !== undefined) return webglCache;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    webglCache = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // do not spend one of the page's contexts on the test
  } catch { webglCache = false; }
  return webglCache;
}

function signals(userMode: Mode): DeviceSignals {
  const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number }; deviceMemory?: number };
  return { userMode, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, downlinkMbps: n.connection?.downlink,
    deviceMemoryGb: n.deviceMemory, cores: n.hardwareConcurrency, webgl: hasWebGL() };
}

/** Auto Lite Mode with a visitor override that is remembered. `ready` is false until the browser has been inspected (server render never decides). */
export function useDeviceLite() {
  const [state, setState] = useState<{ ready: boolean; mode: Mode; lite: boolean; reason: string }>({ ready: false, mode: "auto", lite: true, reason: "pending" });
  const compute = useCallback((mode: Mode) => { const d = decideLite(signals(mode)); setState({ ready: true, mode, lite: d.lite, reason: d.reason }); }, []);
  useEffect(() => {
    let mode: Mode = "auto";
    try { const v = localStorage.getItem(KEY); if (v === "lite" || v === "full") mode = v; } catch { /* private mode */ }
    compute(mode);
  }, [compute]);
  const setMode = useCallback((m: Mode) => { try { if (m === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch { /* ignore */ } compute(m); }, [compute]);
  return { ...state, setMode };
}
