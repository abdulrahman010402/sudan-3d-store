import { createHash } from "node:crypto";
import { getStorage } from "@store/core";

export const dynamic = "force-dynamic";

/** Public, immutable 3D files (glb and poster). Only keys under public3d/ with a uuid name are served, so receipts and waybills can never leak through here. */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[0-9a-f-]{36}\.(glb|webp)$/i.test(file)) return new Response("not found", { status: 404 });
  const f = await getStorage().get(`public3d/${file}`);
  if (!f) return new Response("not found", { status: 404 });
  const etag = `"${createHash("sha1").update(f.data).digest("hex")}"`;
  const headers = { "content-type": file.toLowerCase().endsWith(".glb") ? "model/gltf-binary" : f.contentType, "cache-control": "public, max-age=31536000, immutable", etag, "x-content-type-options": "nosniff" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(f.data), { headers });
}
