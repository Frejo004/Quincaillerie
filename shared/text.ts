/** Minuscules, sans accents ni espaces superflus : « Électricité » → « electricite ». */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

type Searchable = { name: string; sku?: string | null; barcode?: string | null };

/** Chaque mot saisi doit apparaître, dans n'importe quel ordre. */
export function searchProducts<T extends Searchable>(products: T[], query: string): T[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter(product => {
    const text = normalizeText(`${product.name} ${product.sku ?? ""} ${product.barcode ?? ""}`);
    return words.every(word => text.includes(word));
  });
}

/** Article désigné sans ambiguïté par un scan ou la touche Entrée : code exact, sinon résultat unique. */
export function resolveScan<T extends Searchable>(products: T[], query: string): T | null {
  const code = normalizeText(query);
  if (!code) return null;
  const exact = products.filter(product => [product.barcode, product.sku].some(value => value && normalizeText(value) === code));
  const candidates = exact.length ? exact : searchProducts(products, query);
  return candidates.length === 1 ? candidates[0] : null;
}
