import { shipmentIntercitySchema, shipmentLocalSchema } from "@store/shared";
import { guard, json } from "../../../../../../../lib/api";
import { MAX_WAYBILL_BYTES, dispatchOrder } from "../../../../../../../lib/fulfillment";

export const dynamic = "force-dynamic";

/**
 * POST multipart (needs shipments:manage). Atbara: courierName, courierPhone?. Other states: carrierType, carrierName,
 * waybillNumber, driverOrOfficePhone, expectedArrival?, waybill (image). Moves the order to OUT_FOR_LOCAL_DELIVERY / SHIPPED_INTERCITY.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("shipments:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  const form = await req.formData().catch(() => null);
  if (!form || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "multipart form required" }, 400);
  const str = (k: string) => { const v = form.get(k); return typeof v === "string" && v.trim() ? v : undefined; };
  const file = form.get("waybill");
  if (file instanceof File && file.size > MAX_WAYBILL_BYTES) return json({ error: "waybill image must be at most 5 MB" }, 413);
  const waybill = file instanceof File && file.size ? Buffer.from(await file.arrayBuffer()) : undefined;
  const isLocal = str("courierName") !== undefined;
  const parsed = isLocal
    ? shipmentLocalSchema.safeParse({ courierName: str("courierName"), courierPhone: str("courierPhone") })
    : shipmentIntercitySchema.safeParse({ carrierType: str("carrierType"), carrierName: str("carrierName"), waybillNumber: str("waybillNumber"),
        driverOrOfficePhone: str("driverOrOfficePhone"), expectedArrival: str("expectedArrival") });
  if (!parsed.success) return json({ error: "invalid request", fields: parsed.error.issues.map((i) => i.path.join(".")) }, 400);
  const r = await dispatchOrder(id, a.id, isLocal ? { local: parsed.data as never } : { intercity: parsed.data as never, waybill });
  return r.ok ? json({ ok: true, status: r.status, shipmentId: r.shipmentId }, 201) : json({ error: r.error }, r.status);
}
