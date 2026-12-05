// Writes a small valid glTF 2.0 binary (a coloured box with a hole-free mesh) for tests: node scripts/make-test-glb.mjs out.glb [hexColor]
import fs from "node:fs";
const [out = "test.glb", hex = "d4a017"] = process.argv.slice(2);
const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const P = [], N = [], I = [];
const faces = [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]];
for (const [n, u, v] of faces) {
  const base = P.length / 3;
  for (const [a, b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { for (let k = 0; k < 3; k++) P.push((n[k] + u[k] * a + v[k] * b) * 0.5 * (k === 1 ? 1.4 : 1)); N.push(...n); }
  I.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
const pos = Buffer.from(new Float32Array(P).buffer), nor = Buffer.from(new Float32Array(N).buffer), idx = Buffer.from(new Uint16Array(I).buffer);
const bin = Buffer.concat([pos, nor, idx]);
const mn = [0, 1, 2].map((k) => Math.min(...P.filter((_, i) => i % 3 === k))), mx = [0, 1, 2].map((k) => Math.max(...P.filter((_, i) => i % 3 === k)));
const json = { asset: { version: "2.0", generator: "test" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0.2, roughnessFactor: 0.5 } }],
  buffers: [{ byteLength: bin.length }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: nor.length }, { buffer: 0, byteOffset: pos.length + nor.length, byteLength: idx.length }],
  accessors: [{ bufferView: 0, componentType: 5126, count: P.length / 3, type: "VEC3", min: mn, max: mx }, { bufferView: 1, componentType: 5126, count: N.length / 3, type: "VEC3" }, { bufferView: 2, componentType: 5123, count: I.length, type: "SCALAR" }] };
let j = Buffer.from(JSON.stringify(json)); while (j.length % 4) j = Buffer.concat([j, Buffer.from(" ")]);
const total = 12 + 8 + j.length + 8 + bin.length, b = Buffer.alloc(total);
b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(total, 8);
b.writeUInt32LE(j.length, 12); b.writeUInt32LE(0x4e4f534a, 16); j.copy(b, 20);
b.writeUInt32LE(bin.length, 20 + j.length); b.writeUInt32LE(0x004e4942, 24 + j.length); bin.copy(b, 28 + j.length);
fs.writeFileSync(out, b); console.log(out, total, "bytes");
