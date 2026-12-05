/** WCAG 2.x contrast helpers, client-safe. Used by the Hero to keep text readable on any product colour (AA = 4.5:1). */
const clamp = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return [229, 229, 229];
  const n = parseInt(m[1]!, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string): number { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); }
/**
 * White, near-black (#111) or pure black, whichever the colour needs. White vs #111: pick the higher contrast; if that is still under AA (4.5), mid-tone
 * backgrounds fall back to pure black (the best of white and black is always at least 4.58:1, so AA always holds).
 */
export function readableText(bgHex: string): "#ffffff" | "#111111" | "#000000" {
  const w = contrastRatio(bgHex, "#ffffff"), d = contrastRatio(bgHex, "#111111");
  if (Math.max(w, d) >= 4.5) return w >= d ? "#ffffff" : "#111111";
  return contrastRatio(bgHex, "#000000") >= w ? "#000000" : "#ffffff";
}
/** Mix with white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex), t = amount < 0 ? 0 : 255, k = Math.abs(amount);
  return rgbToHex(r + (t - r) * k, g + (t - g) * k, b + (t - b) * k);
}
