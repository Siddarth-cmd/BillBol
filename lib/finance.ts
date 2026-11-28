import { cloudClient } from "./cloud";

export type Part = { id: string; name: string; unit: string; quantity: number; reorder_level: number; purchase_paise: number; selling_paise: number };
export type Movement = { id: string; part_id: string; job_id: string | null; delta: number; balance: number; reason: string; created_at: string };
export type Payment = { id: string; invoice_id: string; amount_paise: number; method: string; status: "pending" | "completed" | "reversed"; reference: string; created_at: string };
type Billing = { contact: string; tax_bps: number };
type Discount = { job_id: string; discount_paise: number };
export type FinanceData = { parts: Part[]; moves: Movement[]; payments: Payment[]; billing: Billing; discounts: Discount[] };
async function pages<T>(table: string, garageId: string, order: string, ascending = true): Promise<T[]> {
  const result: T[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await cloudClient().from(table).select("*").eq("garage_id", garageId)
      .order(order, { ascending }).range(start, start + 499);
    if (error) throw Error(error.message);
    result.push(...(data as T[]));
    if (data.length < 500) return result;
  }
}
export async function readFinance(garageId: string): Promise<FinanceData> {
  const [parts, moves, payments, settings, discounts] = await Promise.all([
    pages<Part>("spare_parts", garageId, "name"), pages<Movement>("inventory_transactions", garageId, "id"),
    pages<Payment>("payments", garageId, "id"), pages<Billing>("garage_billing", garageId, "garage_id"),
    pages<Discount>("job_discounts", garageId, "job_id"),
  ]);
  moves.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { parts, moves, payments, billing: settings[0] ?? { contact: "", tax_bps: 0 }, discounts };
}
export async function readTerms(garageId: string, jobId: string) {
  const [billing, job] = await Promise.all([
    cloudClient().from("garage_billing").select("tax_bps").eq("garage_id", garageId).maybeSingle(),
    cloudClient().from("job_discounts").select("discount_paise").eq("garage_id", garageId).eq("job_id", jobId).maybeSingle(),
  ]);
  if (billing.error || job.error) throw Error((billing.error || job.error)!.message);
  return { discount: Number(job.data?.discount_paise ?? 0), taxBps: Number(billing.data?.tax_bps ?? 0) };
}
export async function writeFinance(garageId: string, action: string, data: Record<string, unknown>) {
  // Keep the same key across refresh/retry after a lost acknowledgement. Persist only its digest and key.
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([garageId, action, data])));
  const signature = "billbol.finance.request." + Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
  const key = sessionStorage.getItem(signature) ?? crypto.randomUUID();
  sessionStorage.setItem(signature, key);
  const result = await cloudClient().rpc("billbol_finance_action", { p_garage: garageId, p_action: action, p_data: data, p_key: key });
  if (result.error) throw Error(result.error.message);
  sessionStorage.removeItem(signature);
}
export function paise(value: string): number {
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(value.trim())) throw Error("Enter a non-negative amount with up to two decimal places.");
  const [whole, cents = ""] = value.trim().split(".");
  return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
}
export function paymentBalance(total: number, payments: Payment[]) {
  const received = payments.reduce((n, p) => n + (p.status === "completed" ? Number(p.amount_paise) : 0), 0);
  const pending = payments.reduce((n, p) => n + (p.status === "pending" ? Number(p.amount_paise) : 0), 0);
  return { received, pending, outstanding: total - received, available: total - received - pending };
}
export type InvoiceAmounts = {
  subtotal_paise?: number; discount_paise?: number; tax_bps?: number; tax_paise?: number; garage_contact?: string;
};
