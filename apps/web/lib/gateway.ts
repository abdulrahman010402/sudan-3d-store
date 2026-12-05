import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * PaymentPort (doc 4.1): what the order code needs from an automatic gateway (SyberPay Plus, Cashi Pay).
 * Business logic never sees a provider payload, only these types. To add a provider, write one GatewayAdapter.
 *
 * IMPORTANT: SyberPay and Cashi have not given us their API documents or merchant keys yet. The only adapter here is a
 * "sandbox" adapter with a signed-webhook format defined in this repo (see docs in README). When the real contracts arrive,
 * only `parseEvent`, `verify` and `createSession` of the matching adapter change.
 */
export type GatewayProvider = "SYBERPAY" | "MYCASHI";
export const GATEWAY_PROVIDERS: GatewayProvider[] = ["SYBERPAY", "MYCASHI"];
export const GATEWAY_NAME_AR: Record<GatewayProvider, string> = { SYBERPAY: "سايبر باي بلس (بطاقة iPIN)", MYCASHI: "كاشي (QR)" };

export type GatewayEvent = { eventId: string; type: "SUCCEEDED" | "FAILED"; sessionRef: string; orderRef: string; amountSdg: number; currency: string; reason?: string };
export type Session = { sessionRef: string; checkoutUrl: string };

export interface GatewayAdapter {
  provider: GatewayProvider;
  createSession(i: { orderRef: string; amountSdg: number; returnUrl: string }): Promise<Session>;
  checkoutUrl(sessionRef: string): string;
  /** Throws if the signature, timestamp or body is not acceptable. Must be constant-time on the signature. */
  verify(rawBody: string, headers: Headers): void;
  parseEvent(rawBody: string): GatewayEvent;
}

const TOLERANCE_SEC = 300;
export const sign = (secret: string, timestamp: string, rawBody: string) => createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");

/** Generic HMAC-SHA256 adapter. Headers: x-timestamp (unix seconds), x-signature (hex of HMAC(secret, `${timestamp}.${rawBody}`)). */
function hmacAdapter(provider: GatewayProvider, secret: string): GatewayAdapter {
  const sandboxBase = (process.env.GATEWAY_SANDBOX_URL ?? "https://sandbox.invalid").replace(/\/$/, "");
  const checkoutUrl = (ref: string) => `${sandboxBase}/${provider.toLowerCase()}/checkout/${ref}`;
  return {
    provider, checkoutUrl,
    async createSession({ orderRef, amountSdg }) {
      if ((process.env.GATEWAY_MODE ?? "sandbox") !== "sandbox") throw new Error("live gateway mode is not implemented: needs the provider's API document and merchant keys");
      void orderRef; void amountSdg;
      const sessionRef = `sbx_${randomBytes(9).toString("hex")}`;
      return { sessionRef, checkoutUrl: checkoutUrl(sessionRef) };
    },
    verify(rawBody, headers) {
      const ts = headers.get("x-timestamp") ?? "", sig = headers.get("x-signature") ?? "";
      if (!/^\d{9,12}$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > TOLERANCE_SEC) throw new Error("stale or missing timestamp");
      const want = Buffer.from(sign(secret, ts, rawBody)), got = Buffer.from(sig);
      if (got.length !== want.length || !timingSafeEqual(got, want)) throw new Error("bad signature");
    },
    parseEvent(rawBody) {
      const j = JSON.parse(rawBody) as Record<string, unknown>;
      const type = j.type === "payment.succeeded" ? "SUCCEEDED" : j.type === "payment.failed" ? "FAILED" : null;
      const amount = Number(j.amount);
      if (!type || typeof j.eventId !== "string" || typeof j.sessionRef !== "string" || typeof j.orderRef !== "string" || !Number.isFinite(amount) || typeof j.currency !== "string" || !j.eventId.length || j.eventId.length > 100)
        throw new Error("malformed event");
      return { eventId: j.eventId, type, sessionRef: j.sessionRef, orderRef: j.orderRef, amountSdg: amount, currency: j.currency.toUpperCase(), reason: typeof j.reason === "string" ? j.reason.slice(0, 200) : undefined };
    },
  };
}

/** A provider is on only when its secret is set (GATEWAY_SYBERPAY_SECRET / GATEWAY_MYCASHI_SECRET, at least 16 chars). */
export function getGateway(provider: string): GatewayAdapter | null {
  const p = provider.toUpperCase() as GatewayProvider;
  if (!GATEWAY_PROVIDERS.includes(p)) return null;
  const secret = process.env[`GATEWAY_${p}_SECRET`];
  return secret && secret.length >= 16 ? hmacAdapter(p, secret) : null;
}
export const enabledGateways = () => GATEWAY_PROVIDERS.filter((p) => getGateway(p));
