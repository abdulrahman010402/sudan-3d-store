"use client";
import { useEffect, useState } from "react";

export interface MyDevice { brandId: number; brandName: string; modelId: number; modelName: string }
const KEY = "myDevice";
const EVT = "mydevice-change";

export function readDevice(): MyDevice | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; }
}
export function saveDevice(d: MyDevice | null) {
  if (d) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVT));
}
/** Selected device, persisted in localStorage (FR-02.2). null until hydrated or when none chosen. */
export function useMyDevice() {
  const [device, setDevice] = useState<MyDevice | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => { setDevice(readDevice()); setReady(true); };
    sync();
    window.addEventListener(EVT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return { device, ready };
}
