import { MODELS, planPrice } from "./types";
import type { ModelId, Plan } from "./types";

/** Demo gateway only: no network calls, no money moves. */
export type PayMethod = "upi" | "qr" | "card" | "netbanking" | "paypal";

export interface Order {
  orderId: string;
  models: ModelId[];
  plan: Plan;
  subtotal: number;
  gst: number;
  total: number;
}

/** Display assumption: 18% GST added on top of the listed price. */
const GST_RATE = 0.18;

export async function createOrder(models: ModelId[], plan: Plan = "monthly"): Promise<Order> {
  const subtotal = MODELS.filter((m) => models.includes(m.id)).reduce((sum, m) => sum + planPrice(m, plan), 0);
  const gst = Math.round(subtotal * GST_RATE);
  return {
    orderId: `DEMO-${Date.now().toString(36).toUpperCase()}`,
    models,
    plan,
    subtotal,
    gst,
    total: subtotal + gst,
  };
}

export async function confirmPayment(
  orderId: string,
  method: PayMethod,
  opts: { simulateFailure?: boolean } = {},
): Promise<{ ok: boolean; error?: string }> {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  return opts.simulateFailure
    ? { ok: false, error: `Test failure for order ${orderId} (${method}). No money was taken.` }
    : { ok: true };
}