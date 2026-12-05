/**
 * Canvas Manager (doc 3.2): browsers allow only a handful of WebGL contexts per page, and phones allow fewer.
 * Every 3D viewer asks for a slot; when none is free it shows its poster until another viewer leaves the screen.
 */
export const MAX_ACTIVE_CANVASES = 2;
type Stats = { active: number; peak: number; created: number; disposed: number };
declare global { interface Window { __three?: Stats } }

const active = new Set<string>();
const listeners = new Set<() => void>();
const stats = (): Stats | null => (typeof window === "undefined" ? null : (window.__three ??= { active: 0, peak: 0, created: 0, disposed: 0 }));
const sync = () => { const s = stats(); if (s) { s.active = active.size; s.peak = Math.max(s.peak, active.size); } listeners.forEach((l) => l()); };

export function acquireSlot(id: string): boolean {
  if (active.has(id)) return true;
  if (active.size >= MAX_ACTIVE_CANVASES) return false;
  active.add(id); sync(); return true;
}
export function releaseSlot(id: string) { if (active.delete(id)) sync(); }
export function onSlotsChanged(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function noteCreated() { const s = stats(); if (s) s.created++; }
export function noteDisposed() { const s = stats(); if (s) s.disposed++; }

/** A modal quick view takes priority: while one is open, background viewers (Hero, Orbit) give up their GPU context. */
let modals = 0;
export const modalOpen = () => modals > 0;
export function setModal(open: boolean) { modals = Math.max(0, modals + (open ? 1 : -1)); listeners.forEach((l) => l()); }
