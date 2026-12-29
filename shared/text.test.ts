import { describe, expect, it } from "vitest";
import { resolveScan, searchProducts } from "./text";

const cable = { name: "Câble électrique 2,5 mm", sku: "EL-1", barcode: "600123" };
const cable2 = { name: "Câble téléphone", sku: "EL-10", barcode: "6001234" };
const products = [cable, cable2, { name: "Ciment", sku: null, barcode: null }];

describe("recherche d’articles", () => {
  it("ignore accents, majuscules et ordre des mots", () => {
    expect(searchProducts(products, "ELECTRIQUE cable")).toEqual([cable]);
    expect(searchProducts(products, "  ")).toHaveLength(3);
  });
  it("préfère le code exact et refuse de deviner", () => {
    expect(resolveScan(products, "600123")).toBe(cable);
    expect(resolveScan(products, "el-1")).toBe(cable);
    expect(resolveScan(products, "cable")).toBeNull();
    expect(resolveScan(products, "ciment")?.name).toBe("Ciment");
    expect(resolveScan(products, "")).toBeNull();
  });
});
