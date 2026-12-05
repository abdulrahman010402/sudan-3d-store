import { getStorage, verifySignedFile } from "@store/core";

export const dynamic = "force-dynamic";

/** Serves private files only with a valid, unexpired signature (local storage driver). */
export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const sp = new URL(req.url).searchParams;
  const k = key.map(decodeURIComponent).join("/");
  if (!verifySignedFile(k, Number(sp.get("exp")), sp.get("sig") ?? "")) return new Response("forbidden", { status: 403 });
  const f = await getStorage().get(k);
  if (!f) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "content-type": f.contentType, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline" } });
}
