import { describe, expect, it } from "vitest";
import { contrastRatio, readableText, shade } from "@store/shared";

describe("contrast", () => {
  it("known ratios", () => { expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0); expect(contrastRatio("#777777", "#777777")).toBe(1); });
  it("readableText always reaches WCAG AA (4.5) over 4000 random colours and the awkward mid-tones", () => {
    let min = 99;
    for (let i = 0; i < 4000; i++) { const h = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"); min = Math.min(min, contrastRatio(h, readableText(h))); }
    for (const h of ["#777777", "#757575", "#808080", "#767676", "#7a7a7a", "#ff6600", "#00a0a0", "#c0392b"]) min = Math.min(min, contrastRatio(h, readableText(h)));
    expect(min).toBeGreaterThanOrEqual(4.5);
  });
  it("dark backgrounds get white text, light get dark", () => { expect(readableText("#1a1a2e")).toBe("#ffffff"); expect(readableText("#f5e6c8")).toBe("#111111"); });
  it("shade mixes toward white or black", () => { expect(shade("#000000", 0.5)).toBe("#808080"); expect(shade("#ffffff", -0.5)).toBe("#808080"); });
});
