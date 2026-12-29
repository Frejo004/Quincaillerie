import { useEffect, useState } from "react";

export type CartItem = { productId: string; name: string; quantity: number; unitId?: string; unitName: string; baseQtyPerUnit: number; unitPriceFcfa: number };
export type Tender = { idempotencyKey: string; method: "cash" | "mobile_money" | "bank_transfer" | "cheque"; amountFcfa: number | null; reference: string };
export type SalePayload = {
  idempotencyKey: string; receiptNo: string; customerName?: string; discountFcfa: number;
  items: { productId: string; quantity: string; unitId?: string; unitPriceFcfa: number }[];
  payments: { idempotencyKey: string; method: Tender["method"]; amountFcfa: number; reference?: string }[];
};
export type SaleDraft = {
  /** Reste la même jusqu'au succès : le serveur reconnaît ainsi une vente déjà enregistrée. */
  idempotencyKey: string;
  cart: CartItem[];
  discountFcfa: number;
  customerName: string;
  creditOnly: boolean;
  tenders: Tender[];
  /** Vente envoyée dont la réponse n'est pas encore connue. */
  pending: SalePayload | null;
};

export const newTender = (method: Tender["method"] = "cash", amountFcfa: number | null = null): Tender =>
  ({ idempotencyKey: crypto.randomUUID(), method, amountFcfa, reference: "" });

export const emptyDraft = (): SaleDraft =>
  ({ idempotencyKey: crypto.randomUUID(), cart: [], discountFcfa: 0, customerName: "", creditOnly: false, tenders: [newTender()], pending: null });

/** Vente en cours, conservée si l'on change d'écran ou recharge la page. */
export function useSaleDraft(userId: number) {
  const key = `quincaillerie-vente-${userId}`;
  const [draft, setDraft] = useState<SaleDraft>(() => {
    try {
      return { ...emptyDraft(), ...JSON.parse(sessionStorage.getItem(key) ?? "{}") };
    } catch {
      return emptyDraft();
    }
  });
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(draft)); } catch { /* stockage indisponible : la vente reste en mémoire */ }
  }, [key, draft]);
  const patch = (values: Partial<SaleDraft>) => setDraft(current => ({ ...current, ...values }));
  return { draft, setDraft, patch };
}
