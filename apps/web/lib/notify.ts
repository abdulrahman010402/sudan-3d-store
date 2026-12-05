import { prisma, type Prisma } from "@store/database";

type Tx = Prisma.TransactionClient;
export type NotifyEvent =
  | "ORDER_CREATED" | "PAYMENT_RECEIVED" | "PAYMENT_APPROVED" | "PAYMENT_REJECTED"
  | "ORDER_PREPARING" | "ORDER_OUT_FOR_DELIVERY" | "ORDER_SHIPPED" | "ORDER_DELIVERED" | "ORDER_DELIVERY_FAILED" | "ORDER_CANCELLED";

const baseUrl = () => (process.env.PUBLIC_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const money = (n: unknown) => Number(n).toLocaleString("en-US");

/** Customer messages in Arabic. Only ORDER_CREATED carries the secret tracking link (the token is not stored anywhere else); later messages point back to it. */
function render(event: NotifyEvent, o: { guestName: string | null; trackingCode: string; totalSdg: unknown; paymentPolicy: string }, extra: { trackUrl?: string; reason?: string }): string {
  const hi = `مرحباً ${o.guestName ?? ""}`.trim();
  const c = o.trackingCode;
  switch (event) {
    case "ORDER_CREATED":
      return o.paymentPolicy === "COD"
        ? `${hi}، استلمنا طلبك ${c}. الدفع عند الاستلام (${money(o.totalSdg)} ج.س). تابع طلبك: ${extra.trackUrl}`
        : `${hi}، استلمنا طلبك ${c}. حوّل ${money(o.totalSdg)} ج.س وارفع صورة الإشعار خلال 30 دقيقة وإلا تنتهي مهلة الحجز. تابع وارفع الإشعار من هنا: ${extra.trackUrl}`;
    case "PAYMENT_RECEIVED": return `${hi}، استلمنا إشعار التحويل للطلب ${c} وهو قيد المراجعة. سنخبرك فور التأكيد.`;
    case "PAYMENT_APPROVED": return `${hi}، تم تأكيد دفعك للطلب ${c}. نبدأ التجهيز قريباً.`;
    case "PAYMENT_REJECTED": return `${hi}، لم نتمكن من تأكيد التحويل للطلب ${c}${extra.reason ? `: ${extra.reason}` : ""}. افتح رابط التتبع الذي أرسلناه لك وارفع إشعاراً صحيحاً خلال ساعة.`;
    case "ORDER_PREPARING": return `${hi}، طلبك ${c} قيد التجهيز.`;
    case "ORDER_OUT_FOR_DELIVERY": return `${hi}، طلبك ${c} خرج للتوصيل مع المندوب. جهّز المبلغ إذا كان الدفع عند الاستلام.`;
    case "ORDER_SHIPPED": return `${hi}، تم شحن طلبك ${c}. تجد اسم الناقل ورقم البوليصة وصورتها في صفحة التتبع.`;
    case "ORDER_DELIVERED": return `${hi}، تم تسليم طلبك ${c}. شكراً لتسوقك معنا.`;
    case "ORDER_DELIVERY_FAILED": return `${hi}، تعذر توصيل طلبك ${c}. سنتواصل معك لتحديد موعد جديد.`;
    case "ORDER_CANCELLED": return `${hi}، تم إلغاء طلبك ${c}.`;
  }
}

/** Phone is stored as +249... (validated at checkout). wa.me wants digits only. */
export const waDigits = (phone: string) => phone.replace(/\D/g, "");
export const waLink = (phone: string, body: string) => `https://wa.me/${waDigits(phone)}?text=${encodeURIComponent(body)}`;

/**
 * Queue one message. Safe to call twice for the same thing: the dedupe key (order + event + discriminator) is unique.
 * Never throws for a missing phone (staff-created orders may have none).
 */
export async function enqueue(tx: Tx | typeof prisma, orderId: string, event: NotifyEvent, extra: { trackUrl?: string; reason?: string; discriminator?: string } = {}) {
  const o = await tx.order.findUnique({ where: { id: orderId }, select: { guestName: true, guestPhone: true, guestWhatsapp: true, trackingCode: true, totalSdg: true, paymentPolicy: true } });
  const to = o?.guestWhatsapp || o?.guestPhone;
  if (!o || !to) return;
  const dedupeKey = `${orderId}:${event}:${extra.discriminator ?? ""}`;
  await tx.notification.createMany({ data: [{ orderId, event, toPhone: to, body: render(event, o, extra), dedupeKey }], skipDuplicates: true });
}
export const trackUrl = (code: string, token: string) => `${baseUrl()}/track/${code}?token=${token}`;

// ---------- sending ----------
export type Sender = { channel: string; send(to: string, body: string): Promise<{ id?: string }> };

/** WhatsApp Business Cloud API. WHATSAPP_API_BASE can point at a mock for tests. */
function cloudSender(): Sender {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const base = (process.env.WHATSAPP_API_BASE ?? "https://graph.facebook.com/v21.0").replace(/\/$/, "");
  if (!token || !phoneId) throw new Error("WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required for cloud mode");
  return {
    channel: "cloud_api",
    async send(to, body) {
      const r = await fetch(`${base}/${phoneId}/messages`, {
        method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ messaging_product: "whatsapp", to: waDigits(to), type: "text", text: { body, preview_url: true } }),
      });
      if (!r.ok) throw new Error(`whatsapp ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = (await r.json().catch(() => ({}))) as { messages?: { id?: string }[] };
      return { id: j.messages?.[0]?.id };
    },
  };
}
/** manual (default): nothing is sent automatically, staff open the wa.me link from the dashboard. cloud: automatic. */
export function getSender(): Sender | null {
  return (process.env.WHATSAPP_MODE ?? "manual") === "cloud" ? cloudSender() : null;
}

const MAX_ATTEMPTS = 5;
const backoffMin = (attempt: number) => Math.min(60, 2 ** attempt);

/** Send due messages. Each row is claimed with a compare-and-set on next_attempt_at, so two dispatchers never send the same row. */
export async function dispatchPending(limit = 50, sender: Sender | null = getSender()): Promise<{ mode: string; sent: number; failed: number; skipped?: string }> {
  if (!sender) return { mode: "manual", sent: 0, failed: 0, skipped: "manual mode: staff send from the dashboard" };
  const due = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM notifications WHERE status = 'PENDING' AND next_attempt_at <= (now() at time zone 'utc') ORDER BY created_at LIMIT ${limit}`;
  let sent = 0, failed = 0;
  for (const { id } of due) {
    const claimed = await prisma.$queryRaw<{ to_phone: string; body: string; attempts: number }[]>`
      UPDATE notifications SET attempts = attempts + 1, next_attempt_at = (now() at time zone 'utc') + interval '5 minutes'
      WHERE id = ${id}::uuid AND status = 'PENDING' AND next_attempt_at <= (now() at time zone 'utc') RETURNING to_phone, body, attempts`;
    if (!claimed[0]) continue;
    const n = claimed[0];
    try {
      const r = await sender.send(n.to_phone, n.body);
      await prisma.notification.updateMany({ where: { id, status: "PENDING" }, data: { status: "SENT", sentAt: new Date(), channel: sender.channel, providerMessageId: r.id ?? null, lastError: null, body: redact(n.body) } });
      sent++;
    } catch (e) {
      const last = n.attempts >= MAX_ATTEMPTS;
      await prisma.notification.updateMany({ where: { id, status: "PENDING" }, data: { lastError: String((e as Error).message).slice(0, 300), ...(last ? { status: "FAILED" as const } : { nextAttemptAt: new Date(Date.now() + backoffMin(n.attempts) * 60_000) }) } });
      failed++;
    }
  }
  return { mode: sender.channel, sent, failed };
}

/** Once sent, the secret tracking token does not need to stay in the outbox. */
export const redact = (body: string) => body.replace(/token=[A-Za-z0-9_-]+/g, "token=[hidden]");
