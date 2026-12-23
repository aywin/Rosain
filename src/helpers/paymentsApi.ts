// Paiement des formules : tout passe par le backend (la clé SasPay n'est jamais côté navigateur).
import { buildApiUrl } from "@/config/api";
import { bearerHeader } from "@/helpers/directoryApi";
import { ApiError } from "@/helpers/contentApi";

export type PaymentStatus = "CREATED" | "PENDING" | "PAID" | "FAILED" | "REVIEW" | "INIT_FAILED";

export interface Payment {
  id: string;
  status: PaymentStatus;
  plan: string;
  amount: number;
  currency: string;
  duration_days: number;
  plan_until: string | null;
  checkout_url: string | null;
  created_at?: string | null;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = { ...(await bearerHeader()), "Content-Type": "application/json" };
  const res = await fetch(buildApiUrl(`/payments${path}`), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const d = await res.json(); if (typeof d.detail === "string") msg = d.detail; } catch { /* corps vide */ }
    throw new ApiError(res.status, msg);
  }
  return res.json();
}

export const startCheckout = (plan: string) => call<{ payment_id: string; checkout_url: string }>("POST", "/checkout", { plan });
export const getPayment = (id: string) => call<Payment>("GET", `/${encodeURIComponent(id)}`);
export const myPayments = () => call<{ payments: Payment[] }>("GET", "/mine").then((r) => r.payments);

export const PLAN_LABELS: Record<string, string> = { gratuit: "Gratuit", eleve: "Élève", famille: "Famille" };

export function formatXof(amount: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}
