export type PaymentInput = {
  method: "cash" | "mobile_money" | "bank_transfer" | "cheque";
  amountFcfa: number;
  reference?: string;
};

export function parseQuantity(value: string | number): number {
  const source = String(value).trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,3})?$/.test(source)) {
    throw new Error("Saisissez une quantité positive avec au plus trois décimales.");
  }
  const quantity = Number(source);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("La quantité doit être supérieure à zéro.");
  }
  return quantity;
}

export function assertFcfa(value: number, label = "Montant"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} doit être un montant entier positif en FCFA.`);
  }
  return value;
}

export function calculateLineTotal(quantity: number, unitPriceFcfa: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantité invalide.");
  assertFcfa(unitPriceFcfa, "Prix unitaire");
  const total = Math.round(quantity * unitPriceFcfa);
  if (!Number.isSafeInteger(total)) throw new Error("Montant de ligne trop élevé.");
  return total;
}

export function validateSaleAmounts(args: {
  subtotalFcfa: number;
  discountFcfa: number;
  payments: PaymentInput[];
}): { totalFcfa: number; paidFcfa: number; creditFcfa: number } {
  const subtotal = assertFcfa(args.subtotalFcfa, "Sous-total");
  const discount = assertFcfa(args.discountFcfa, "Remise");
  if (discount > subtotal) throw new Error("La remise ne peut pas dépasser le sous-total.");
  const totalFcfa = subtotal - discount;
  const paidFcfa = args.payments.reduce((sum, payment) => sum + assertFcfa(payment.amountFcfa, "Paiement"), 0);
  if (!Number.isSafeInteger(paidFcfa) || paidFcfa > totalFcfa) {
    throw new Error("Le total des paiements dépasse le montant de la vente.");
  }
  for (const payment of args.payments) {
    if (payment.method === "mobile_money" && !payment.reference?.trim()) {
      throw new Error("La référence Mobile Money est obligatoire.");
    }
  }
  return { totalFcfa, paidFcfa, creditFcfa: totalFcfa - paidFcfa };
}

export function assertAbovePriceFloor(unitPriceFcfa: number, minimumBasePriceFcfa: number | null, baseQtyPerUnit: number): void {
  assertFcfa(unitPriceFcfa, "Prix unitaire");
  if (!Number.isFinite(baseQtyPerUnit) || baseQtyPerUnit <= 0) throw new Error("Conversion d’unité invalide.");
  if (minimumBasePriceFcfa !== null && unitPriceFcfa < Math.round(minimumBasePriceFcfa * baseQtyPerUnit)) {
    throw new Error("Le prix proposé est inférieur au prix plancher autorisé.");
  }
}
