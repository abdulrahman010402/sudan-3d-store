/** Client-safe (no Node imports): used by the browser to pick Lite Mode. */
export type DeviceSignals = {
  userMode?: "auto" | "lite" | "full" | null;
  saveData?: boolean; effectiveType?: string; downlinkMbps?: number;
  deviceMemoryGb?: number; cores?: number; webgl?: boolean; reducedMotion?: boolean;
};
export type LiteDecision = { lite: boolean; reason: string };

/** Lite Mode (NFR): static images instead of WebGL on weak networks, weak devices, or when the visitor chooses it. The visitor's own choice always wins. */
export function decideLite(s: DeviceSignals): LiteDecision {
  if (s.userMode === "lite") return { lite: true, reason: "user" };
  if (s.webgl === false) return { lite: true, reason: "no-webgl" };
  if (s.userMode === "full") return { lite: false, reason: "user" };
  if (s.saveData) return { lite: true, reason: "save-data" };
  if (s.effectiveType === "slow-2g" || s.effectiveType === "2g") return { lite: true, reason: "slow-network" };
  if (s.effectiveType === "3g" && (s.downlinkMbps ?? 0) < 1.2) return { lite: true, reason: "slow-network" };
  if (s.deviceMemoryGb !== undefined && s.deviceMemoryGb <= 2) return { lite: true, reason: "low-memory" };
  if (s.cores !== undefined && s.cores <= 2) return { lite: true, reason: "low-cpu" };
  return { lite: false, reason: "capable" };
}
