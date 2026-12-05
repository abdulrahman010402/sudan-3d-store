import { describe, it, expect } from "vitest";
import { can, hashPassword, verifyPassword } from "@store/core";

describe("RBAC (FR-07.1)", () => {
  it("verifier can verify payments but not manage settings or catalog", () => {
    const a = { id: "1", role: "VERIFIER" as const };
    expect(can(a, "payments:verify")).toBe(true);
    expect(can(a, "settings:manage")).toBe(false);
    expect(can(a, "catalog:manage")).toBe(false);
  });
  it("dispatcher handles shipments only", () => {
    const a = { id: "1", role: "DISPATCHER" as const };
    expect(can(a, "shipments:manage")).toBe(true);
    expect(can(a, "payments:verify")).toBe(false);
  });
  it("owner has everything except vendor-scoped permissions", () => {
    const a = { id: "1", role: "SUPER_ADMIN" as const };
    expect(can(a, "staff:manage")).toBe(true);
    expect(can(a, "vendor:own_products")).toBe(false);
  });
  it("vendor role is closed by default", () => {
    delete process.env.VENDORS_ENABLED;
    expect(can({ id: "1", role: "VENDOR" }, "vendor:own_products")).toBe(false);
    process.env.VENDORS_ENABLED = "true";
    expect(can({ id: "1", role: "VENDOR" }, "vendor:own_products")).toBe(true);
    delete process.env.VENDORS_ENABLED;
  });
  it("anonymous has nothing", () => expect(can(null, "orders:view")).toBe(false));
  it("password hashing round trips", async () => {
    const h = await hashPassword("secret-123");
    expect(await verifyPassword("secret-123", h)).toBe(true);
    expect(await verifyPassword("nope", h)).toBe(false);
  });
});
