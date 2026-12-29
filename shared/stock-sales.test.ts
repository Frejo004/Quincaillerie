import { describe, expect, it } from "vitest";
import { assertAbovePriceFloor, assertFcfa, calculateLineTotal, parseQuantity, validateSaleAmounts } from "./stock-sales";

describe("règles stock et vente", () => {
  it("accepte une quantité décimale française et rejette les valeurs invalides", () => {
    expect(parseQuantity("2,5")).toBe(2.5);
    expect(parseQuantity("3.125")).toBe(3.125);
    expect(() => parseQuantity("0")).toThrow(/supérieure à zéro/);
    expect(() => parseQuantity("-1")).toThrow();
    expect(() => parseQuantity("1.2345")).toThrow();
  });

  it("conserve les montants en FCFA comme entiers et calcule le total d’une ligne", () => {
    expect(assertFcfa(1250)).toBe(1250);
    expect(calculateLineTotal(2.5, 1250)).toBe(3125);
    expect(() => assertFcfa(12.5)).toThrow(/entier/);
    expect(() => assertFcfa(-1)).toThrow();
  });

  it("applique un prix plancher par unité vendue après conversion", () => {
    expect(() => assertAbovePriceFloor(1000, 100, 10)).not.toThrow();
    expect(() => assertAbovePriceFloor(999, 100, 10)).toThrow(/prix plancher/);
    expect(() => assertAbovePriceFloor(50, null, 1)).not.toThrow();
  });

  it("calcule paiements mixtes, partiels et crédits sans écraser les montants", () => {
    expect(validateSaleAmounts({ subtotalFcfa: 10000, discountFcfa: 1000, payments: [
      { method: "cash", amountFcfa: 2000 },
      { method: "mobile_money", amountFcfa: 3000, reference: "TX-123" },
    ] })).toEqual({ totalFcfa: 9000, paidFcfa: 5000, creditFcfa: 4000 });
    expect(validateSaleAmounts({ subtotalFcfa: 900, discountFcfa: 0, payments: [] })).toEqual({ totalFcfa: 900, paidFcfa: 0, creditFcfa: 900 });
  });

  it("refuse les remises excessives, les paiements supérieurs et les références Mobile Money absentes", () => {
    expect(() => validateSaleAmounts({ subtotalFcfa: 1000, discountFcfa: 1001, payments: [] })).toThrow(/remise/);
    expect(() => validateSaleAmounts({ subtotalFcfa: 1000, discountFcfa: 0, payments: [{ method: "cash", amountFcfa: 1001 }] })).toThrow(/dépasse/);
    expect(() => validateSaleAmounts({ subtotalFcfa: 1000, discountFcfa: 0, payments: [{ method: "mobile_money", amountFcfa: 1000 }] })).toThrow(/référence/);
  });
});
