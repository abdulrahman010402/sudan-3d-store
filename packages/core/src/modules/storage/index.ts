import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Private object storage. Receipts and waybills go through this; nothing here is ever public. */
export interface StorageAdapter {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  /** URL valid for ttlSeconds. Local adapter: our signed route. R2: S3 presigned URL. */
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
}

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Detect the real image type from magic bytes (the client-sent type is not trusted). */
export function sniffImage(buf: Buffer): { ext: "jpg" | "png" | "webp"; contentType: string } | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", contentType: TYPES.jpg! };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", contentType: TYPES.png! };
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return { ext: "webp", contentType: TYPES.webp! };
  return null;
}

const secret = () => {
  const s = process.env.STORAGE_SIGNING_SECRET;
  if (!s || s.length < 16) throw new Error("STORAGE_SIGNING_SECRET must be set (16+ chars)");
  return s;
};
const mac = (key: string, exp: number) => createHmac("sha256", secret()).update(`${key}\n${exp}`).digest("hex");

export function verifySignedFile(key: string, exp: number, sig: string, now = Date.now()): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < now) return false;
  const a = Buffer.from(mac(key, exp)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Default: files on local disk outside any public folder, served only through the signed route. */
export class LocalStorage implements StorageAdapter {
  constructor(private dir = process.env.STORAGE_DIR ?? path.resolve(process.cwd(), "storage-private"), private baseUrl = "/api/v1/files") {}
  private resolve(key: string) {
    const p = path.resolve(this.dir, key);
    if (!p.startsWith(path.resolve(this.dir) + path.sep)) throw new Error("bad key");
    return p;
  }
  async put(key: string, data: Buffer) {
    const p = this.resolve(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, data, { flag: "wx" });
  }
  async get(key: string) {
    try {
      const data = await readFile(this.resolve(key));
      return { data, contentType: TYPES[path.extname(key).slice(1)] ?? "application/octet-stream" };
    } catch { return null; }
  }
  async signedUrl(key: string, ttlSeconds: number) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    return `${this.baseUrl}/${key.split("/").map(encodeURIComponent).join("/")}?exp=${exp}&sig=${mac(key, exp)}`;
  }
}

/** Cloudflare R2 (S3 API). Needs R2_* env vars. Loaded lazily so local setups do not need the SDK at runtime. */
export class R2Storage implements StorageAdapter {
  private clientP?: Promise<{ s3: any; sdk: any; presign: any }>;
  constructor(private bucket = process.env.R2_BUCKET ?? "") {
    if (!bucket) throw new Error("R2_BUCKET not set");
  }
  private client() {
    this.clientP ??= (async () => {
      const sdk = await import("@aws-sdk/client-s3");
      const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
      const s3 = new sdk.S3Client({
        region: "auto", endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" },
      });
      return { s3, sdk, presign: getSignedUrl };
    })();
    return this.clientP;
  }
  async put(key: string, data: Buffer, contentType: string) {
    const { s3, sdk } = await this.client();
    await s3.send(new sdk.PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: contentType }));
  }
  async get(key: string) {
    const { s3, sdk } = await this.client();
    try {
      const r = await s3.send(new sdk.GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return { data: Buffer.from(await r.Body.transformToByteArray()), contentType: r.ContentType ?? "application/octet-stream" };
    } catch { return null; }
  }
  async signedUrl(key: string, ttlSeconds: number) {
    const { s3, sdk, presign } = await this.client();
    return presign(s3, new sdk.GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: ttlSeconds });
  }
}

let cached: StorageAdapter | undefined;
export function getStorage(): StorageAdapter {
  cached ??= process.env.STORAGE_DRIVER === "r2" ? new R2Storage() : new LocalStorage();
  return cached;
}
