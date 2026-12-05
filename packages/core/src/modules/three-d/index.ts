/** 3D pipeline rules (doc 3.2 and NFR): what a .glb must look like to be accepted, and when a device gets Lite Mode. */
export const MAX_GLB_BYTES = 2.5 * 1024 * 1024;
export const MAX_POSTER_BYTES = 300 * 1024;

export type GlbCheck = { ok: true; compressed: boolean; meshCount: number; extensions: string[] } | { ok: false; error: string };

/**
 * Structural check of a glTF 2.0 binary. Not a full validator, but it rejects anything that is not a self-contained
 * glb: wrong magic/version/length, bad JSON chunk, or buffers/images that point to an external or remote file.
 */
export function validateGlb(buf: Buffer): GlbCheck {
  if (buf.length < 28) return { ok: false, error: "file too small to be a glb" };
  if (buf.length > MAX_GLB_BYTES) return { ok: false, error: "model is larger than 2.5 MB" };
  if (buf.readUInt32LE(0) !== 0x46546c67) return { ok: false, error: "not a glb file (bad magic)" };
  if (buf.readUInt32LE(4) !== 2) return { ok: false, error: "glTF version 2 required" };
  if (buf.readUInt32LE(8) !== buf.length) return { ok: false, error: "glb length header does not match file size" };
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a || jsonLen < 2 || 20 + jsonLen > buf.length) return { ok: false, error: "missing or broken JSON chunk" };
  let j: { asset?: { version?: string }; meshes?: unknown[]; buffers?: { uri?: string }[]; images?: { uri?: string }[]; extensionsUsed?: string[]; extensionsRequired?: string[] };
  try { j = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")); } catch { return { ok: false, error: "JSON chunk is not valid JSON" }; }
  if (j.asset?.version !== "2.0") return { ok: false, error: "asset.version must be 2.0" };
  if (!Array.isArray(j.meshes) || j.meshes.length === 0) return { ok: false, error: "model has no meshes" };
  for (const r of [...(j.buffers ?? []), ...(j.images ?? [])]) if (r.uri && !r.uri.startsWith("data:")) return { ok: false, error: "external file references are not allowed, embed everything in the glb" };
  const ext = [...new Set([...(j.extensionsUsed ?? []), ...(j.extensionsRequired ?? [])])];
  const supported = new Set(["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_texture_basisu", "KHR_materials_unlit", "KHR_materials_emissive_strength", "KHR_texture_transform", "KHR_mesh_quantization", "KHR_materials_clearcoat", "KHR_materials_sheen", "KHR_materials_transmission", "KHR_materials_ior", "KHR_materials_specular", "KHR_materials_volume", "KHR_lights_punctual"]);
  const bad = (j.extensionsRequired ?? []).filter((e) => !supported.has(e));
  if (bad.length) return { ok: false, error: `unsupported required extension: ${bad.join(", ")}` };
  return { ok: true, compressed: ext.includes("KHR_draco_mesh_compression") || ext.includes("EXT_meshopt_compression"), meshCount: j.meshes.length, extensions: ext };
}

