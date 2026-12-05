import { describe, it, expect } from "vitest";
import { normalizeSudanPhone } from "@store/shared";

describe("Sudan phone validator", () => {
  it.each([["0912345678"], ["912345678"], ["+249912345678"], ["00249 91 234 5678"], ["249912345678"]])("accepts %s", (i) =>
    expect(normalizeSudanPhone(i)).toBe("+249912345678"));
  it.each([["12345"], ["+966573797405"], ["0812345678"], ["abc"]])("rejects %s", (i) =>
    expect(normalizeSudanPhone(i)).toBeNull());
});
