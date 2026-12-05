import { describe, expect, it } from "vitest";
import { validateGlb, MAX_GLB_BYTES } from "@store/core";
import { decideLite } from "@store/shared";

function glb(json: object, extra = 0): Buffer {
  let j = Buffer.from(JSON.stringify(json)); while (j.length % 4) j = Buffer.concat([j, Buffer.from(" ")]);
  const total = 20 + j.length + extra, b = Buffer.alloc(total);
  b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(total, 8); b.writeUInt32LE(j.length, 12); b.writeUInt32LE(0x4e4f534a, 16); j.copy(b, 20);
  return b;
}
const ok = { asset: { version: "2.0" }, meshes: [{}] };

describe("validateGlb", () => {
  it("accepts a plain glb and reports no compression", () => { expect(validateGlb(glb(ok))).toMatchObject({ ok: true, compressed: false, meshCount: 1 }); });
  it("detects draco and meshopt", () => {
    expect(validateGlb(glb({ ...ok, extensionsUsed: ["KHR_draco_mesh_compression"] }))).toMatchObject({ ok: true, compressed: true });
    expect(validateGlb(glb({ ...ok, extensionsUsed: ["EXT_meshopt_compression"] }))).toMatchObject({ ok: true, compressed: true });
  });
  it("rejects text, wrong version, bad length, no meshes", () => {
    expect(validateGlb(Buffer.from("x".repeat(100))).ok).toBe(false);
    const v1 = glb(ok); v1.writeUInt32LE(1, 4); expect(validateGlb(v1).ok).toBe(false);
    const bad = glb(ok); bad.writeUInt32LE(bad.length + 4, 8); expect(validateGlb(bad).ok).toBe(false);
    expect(validateGlb(glb({ asset: { version: "2.0" } })).ok).toBe(false);
  });
  it("rejects external references but allows embedded data", () => {
    expect(validateGlb(glb({ ...ok, buffers: [{ uri: "https://evil.example/x.bin" }] }))).toMatchObject({ ok: false });
    expect(validateGlb(glb({ ...ok, images: [{ uri: "tex.png" }] }))).toMatchObject({ ok: false });
    expect(validateGlb(glb({ ...ok, buffers: [{ uri: "data:application/octet-stream;base64,AAAA" }] })).ok).toBe(true);
  });
  it("rejects unknown required extensions and oversize files", () => {
    expect(validateGlb(glb({ ...ok, extensionsRequired: ["VENDOR_weird"] })).ok).toBe(false);
    expect(validateGlb(glb(ok, MAX_GLB_BYTES)).ok).toBe(false);
  });
});

describe("decideLite", () => {
  it("full mode on a capable device", () => { expect(decideLite({ webgl: true, effectiveType: "4g", deviceMemoryGb: 8, cores: 8 })).toEqual({ lite: false, reason: "capable" }); });
  it("lite on save-data, 2g, slow 3g, low memory, low cpu", () => {
    for (const s of [{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "3g", downlinkMbps: 0.6 }, { deviceMemoryGb: 2 }, { cores: 2 }]) expect(decideLite({ webgl: true, ...s }).lite).toBe(true);
  });
  it("fast 3g stays full", () => { expect(decideLite({ webgl: true, effectiveType: "3g", downlinkMbps: 2 }).lite).toBe(false); });
  it("no webgl is always lite, even if the user asked for full", () => { expect(decideLite({ webgl: false, userMode: "full" })).toEqual({ lite: true, reason: "no-webgl" }); });
  it("the visitor's choice beats auto detection", () => {
    expect(decideLite({ webgl: true, saveData: true, userMode: "full" }).lite).toBe(false);
    expect(decideLite({ webgl: true, userMode: "lite" }).lite).toBe(true);
  });
});
