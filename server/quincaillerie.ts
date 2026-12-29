import { and, desc, eq, inArray, sum } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import {
  cashSessions,
  inventoryLines,
  inventorySessions,
  paymentMovements,
  productCosts,
  products,
  productUnits,
  saleItems,
  sales,
  shopMemberships,
  shops,
  stockMovements,
} from "../drizzle/schema";
import { assertAbovePriceFloor, calculateLineTotal, parseQuantity, validateSaleAmounts, type PaymentInput } from "../shared/stock-sales";

export type ShopRole = "manager" | "seller";

function uuid() { return randomUUID(); }
function number(value: unknown): number { return Number(value ?? 0); }
function dbOrThrow() {
  return getDb().then(db => {
    if (!db) throw new Error("La base de données n’est pas disponible.");
    return db;
  });
}

export async function getMembership(userId: number) {
  const db = await dbOrThrow();
  const rows = await db.select({ shopId: shopMemberships.shopId, role: shopMemberships.role, shopName: shops.name })
    .from(shopMemberships).innerJoin(shops, eq(shops.id, shopMemberships.shopId))
    .where(eq(shopMemberships.userId, userId)).limit(1);
  return rows[0] ?? null;
}

export async function createShop(userId: number, name: string) {
  const db = await dbOrThrow();
  const existing = await db.select({ id: shopMemberships.id }).from(shopMemberships).where(eq(shopMemberships.userId, userId)).limit(1);
  if (existing.length) throw new Error("Votre compte est déjà rattaché à une boutique.");
  const shopId = uuid();
  await db.transaction(async tx => {
    await tx.insert(shops).values({ id: shopId, name: name.trim(), createdBy: userId });
    await tx.insert(shopMemberships).values({ id: uuid(), shopId, userId, role: "manager" });
  });
  return { shopId, name: name.trim(), role: "manager" as const };
}

export async function getWorkspace(userId: number) {
  const db = await dbOrThrow();
  const membership = await getMembership(userId);
  if (!membership) return null;
  const shopId = membership.shopId;
  const productRows = await db.select().from(products).where(and(eq(products.shopId, shopId), eq(products.active, true))).orderBy(products.name);
  const unitRows = await db.select().from(productUnits).where(eq(productUnits.shopId, shopId));
  const unitsByProduct = new Map<string, typeof unitRows>();
  for (const unit of unitRows) unitsByProduct.set(unit.productId, [...(unitsByProduct.get(unit.productId) ?? []), unit]);
  const balances = await db.select({ productId: stockMovements.productId, quantity: sum(stockMovements.quantityBase) })
    .from(stockMovements).where(eq(stockMovements.shopId, shopId)).groupBy(stockMovements.productId);
  const balanceByProduct = new Map(balances.map(row => [row.productId, number(row.quantity)]));
  const recentMovements = await db.select({ movement: stockMovements, productName: products.name })
    .from(stockMovements).innerJoin(products, eq(products.id, stockMovements.productId))
    .where(eq(stockMovements.shopId, shopId)).orderBy(desc(stockMovements.createdAt)).limit(10);
  const openCashRows = await db.select().from(cashSessions)
    .where(and(eq(cashSessions.shopId, shopId), eq(cashSessions.userId, userId), eq(cashSessions.state, "open")))
    .orderBy(desc(cashSessions.openedAt)).limit(1);
  const inventoryRows = await db.select().from(inventorySessions).where(eq(inventorySessions.shopId, shopId)).orderBy(desc(inventorySessions.startedAt)).limit(8);
  const productsWithStock = productRows.map(product => ({
    ...product,
    stockQty: balanceByProduct.get(product.id) ?? 0,
    stockAlertQty: number(product.stockAlertQty),
    units: unitsByProduct.get(product.id) ?? [],
  }));
  return {
    shop: { id: shopId, name: membership.shopName, role: membership.role },
    products: productsWithStock,
    recentMovements: recentMovements.map(({ movement, productName }) => ({ ...movement, productName, quantityBase: number(movement.quantityBase) })),
    inventories: inventoryRows,
    cashSession: openCashRows[0] ?? null,
  };
}

export async function saveProduct(args: {
  shopId: string; userId: number; id?: string; name: string; sku?: string; barcode?: string;
  category: string; baseUnit: string; salePriceFcfa: number; minimumPriceFcfa?: number;
  stockAlertQty: number; purchaseCostFcfa?: number; openingQty?: number;
}) {
  const db = await dbOrThrow();
  const productId = args.id ?? uuid();
  const now = new Date();
  await db.transaction(async tx => {
    if (args.id) {
      const owned = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, args.id), eq(products.shopId, args.shopId))).limit(1);
      if (!owned.length) throw new Error("Article introuvable dans cette boutique.");
      await tx.update(products).set({
        name: args.name.trim(), sku: args.sku?.trim() || null, barcode: args.barcode?.trim() || null,
        category: args.category.trim() || "Divers", baseUnit: args.baseUnit.trim(), salePriceFcfa: args.salePriceFcfa,
        minimumPriceFcfa: args.minimumPriceFcfa ?? null, stockAlertQty: String(args.stockAlertQty), updatedAt: now,
      }).where(and(eq(products.id, args.id), eq(products.shopId, args.shopId)));
      await tx.update(productUnits).set({ unitName: args.baseUnit.trim(), baseQtyPerUnit: "1.000", defaultForSale: true })
        .where(and(eq(productUnits.productId, args.id), eq(productUnits.shopId, args.shopId), eq(productUnits.defaultForSale, true)));
    } else {
      await tx.insert(products).values({
        id: productId, shopId: args.shopId, name: args.name.trim(), sku: args.sku?.trim() || null,
        barcode: args.barcode?.trim() || null, category: args.category.trim() || "Divers", baseUnit: args.baseUnit.trim(),
        salePriceFcfa: args.salePriceFcfa, minimumPriceFcfa: args.minimumPriceFcfa ?? null,
        stockAlertQty: String(args.stockAlertQty), active: true,
      });
      await tx.insert(productUnits).values({ id: uuid(), shopId: args.shopId, productId, unitName: args.baseUnit.trim(), baseQtyPerUnit: "1.000", defaultForSale: true });
      const openingQty = args.openingQty ?? 0;
      if (openingQty > 0) {
        const movementId = uuid();
        await tx.insert(stockMovements).values({
          id: movementId, shopId: args.shopId, productId, actorUserId: args.userId,
          movementType: "purchase_entry", quantityBase: String(openingQty), sourceType: "opening_balance",
          sourceId: productId, reason: "Stock initial à la création de l’article", idempotencyKey: movementId, occurredAt: now,
        });
      }
    }
    if (args.purchaseCostFcfa !== undefined) {
      await tx.insert(productCosts).values({ productId, shopId: args.shopId, purchaseCostFcfa: args.purchaseCostFcfa, updatedAt: now })
        .onConflictDoUpdate({ target: productCosts.productId, set: { shopId: args.shopId, purchaseCostFcfa: args.purchaseCostFcfa, updatedAt: now } });
    }
  });
  return { id: productId };
}

export async function getInventoryDetails(shopId: string, inventoryId: string) {
  const db = await dbOrThrow();
  const sessionRows = await db.select().from(inventorySessions).where(and(eq(inventorySessions.id, inventoryId), eq(inventorySessions.shopId, shopId))).limit(1);
  if (!sessionRows.length) throw new Error("Inventaire introuvable.");
  const lines = await db.select({ line: inventoryLines, productName: products.name, unit: products.baseUnit })
    .from(inventoryLines).innerJoin(products, eq(products.id, inventoryLines.productId))
    .where(and(eq(inventoryLines.inventoryId, inventoryId), eq(inventoryLines.shopId, shopId))).orderBy(products.name);
  return { session: sessionRows[0], lines: lines.map(({ line, productName, unit }) => ({ ...line, productName, unit, expectedQtyBase: number(line.expectedQtyBase), countedQtyBase: line.countedQtyBase === null ? null : number(line.countedQtyBase), differenceQtyBase: line.differenceQtyBase === null ? null : number(line.differenceQtyBase) })) };
}

export async function startInventory(shopId: string, userId: number, note?: string) {
  const db = await dbOrThrow();
  const activeProducts = await db.select().from(products).where(and(eq(products.shopId, shopId), eq(products.active, true)));
  if (!activeProducts.length) throw new Error("Ajoutez d’abord des articles au catalogue.");
  const balances = await db.select({ productId: stockMovements.productId, quantity: sum(stockMovements.quantityBase) })
    .from(stockMovements).where(eq(stockMovements.shopId, shopId)).groupBy(stockMovements.productId);
  const balanceByProduct = new Map(balances.map(row => [row.productId, number(row.quantity)]));
  const inventoryId = uuid();
  await db.transaction(async tx => {
    await tx.insert(inventorySessions).values({ id: inventoryId, shopId, startedBy: userId, status: "counting", scope: "all", note: note?.trim() || null });
    await tx.insert(inventoryLines).values(activeProducts.map(product => ({
      id: uuid(), shopId, inventoryId, productId: product.id,
      expectedQtyBase: String(balanceByProduct.get(product.id) ?? 0), countedQtyBase: null, differenceQtyBase: null,
    })));
  });
  return { inventoryId };
}

export async function recordInventoryCount(shopId: string, inventoryId: string, lineId: string, userId: number, countedQty: number, reason?: string) {
  const db = await dbOrThrow();
  const rows = await db.select({ line: inventoryLines, sessionStatus: inventorySessions.status })
    .from(inventoryLines).innerJoin(inventorySessions, eq(inventorySessions.id, inventoryLines.inventoryId))
    .where(and(eq(inventoryLines.id, lineId), eq(inventoryLines.inventoryId, inventoryId), eq(inventoryLines.shopId, shopId))).limit(1);
  if (!rows.length || rows[0].sessionStatus !== "counting") throw new Error("Cette ligne d’inventaire n’est plus modifiable.");
  const expected = number(rows[0].line.expectedQtyBase);
  const difference = Number((countedQty - expected).toFixed(3));
  await db.update(inventoryLines).set({ countedQtyBase: String(countedQty), differenceQtyBase: String(difference), countedBy: userId, countedAt: new Date(), reason: reason?.trim() || null })
    .where(and(eq(inventoryLines.id, lineId), eq(inventoryLines.shopId, shopId)));
  return { differenceQtyBase: difference };
}

export async function validateInventory(shopId: string, inventoryId: string, userId: number) {
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const sessions = await tx.select().from(inventorySessions).where(and(eq(inventorySessions.id, inventoryId), eq(inventorySessions.shopId, shopId))).limit(1);
    if (!sessions.length) throw new Error("Inventaire introuvable.");
    if (sessions[0].status === "validated") return { alreadyValidated: true };
    if (sessions[0].status !== "counting") throw new Error("Cet inventaire ne peut pas être validé.");
    const lines = await tx.select().from(inventoryLines).where(and(eq(inventoryLines.inventoryId, inventoryId), eq(inventoryLines.shopId, shopId)));
    if (!lines.length || lines.some(line => line.countedQtyBase === null)) throw new Error("Comptez tous les articles avant de valider l’inventaire.");
    const now = new Date();
    await tx.update(inventorySessions).set({ status: "validated", validatedBy: userId, validatedAt: now })
      .where(and(eq(inventorySessions.id, inventoryId), eq(inventorySessions.shopId, shopId), eq(inventorySessions.status, "counting")));
    for (const line of lines) {
      const difference = number(line.countedQtyBase) - number(line.expectedQtyBase);
      if (Math.abs(difference) < 0.0005) continue;
      const movementId = uuid();
      await tx.insert(stockMovements).values({
        id: movementId, shopId, productId: line.productId, actorUserId: userId,
        movementType: "inventory_adjustment", quantityBase: String(Number(difference.toFixed(3))),
        sourceType: "inventory", sourceId: inventoryId, reason: line.reason || "Ajustement d’inventaire",
        idempotencyKey: line.id, occurredAt: now,
      });
      await tx.update(inventoryLines).set({ adjustmentMovementId: movementId }).where(eq(inventoryLines.id, line.id));
    }
    return { alreadyValidated: false, adjustedLines: lines.filter(line => Math.abs(number(line.countedQtyBase) - number(line.expectedQtyBase)) >= 0.0005).length };
  });
}

export async function openCash(shopId: string, userId: number, openingCashFcfa: number) {
  const db = await dbOrThrow();
  const existing = await db.select({ id: cashSessions.id }).from(cashSessions)
    .where(and(eq(cashSessions.shopId, shopId), eq(cashSessions.userId, userId), eq(cashSessions.state, "open"))).limit(1);
  if (existing.length) throw new Error("Une caisse est déjà ouverte sur cette session.");
  const id = uuid();
  await db.insert(cashSessions).values({ id, shopId, userId, state: "open", openingCashFcfa });
  return { id };
}

export async function getCashSummary(shopId: string, sessionId: string) {
  const db = await dbOrThrow();
  const rows = await db.select({ method: paymentMovements.method, amount: sum(paymentMovements.amountFcfa) })
    .from(paymentMovements).innerJoin(sales, eq(sales.id, paymentMovements.saleId))
    .where(and(eq(sales.shopId, shopId), eq(sales.cashSessionId, sessionId), eq(sales.status, "completed")))
    .groupBy(paymentMovements.method);
  return rows.map(row => ({ method: row.method, amountFcfa: number(row.amount) }));
}

export async function closeCash(shopId: string, sessionId: string, userId: number, countedCashFcfa: number, differenceReason?: string) {
  const db = await dbOrThrow();
  const rows = await db.select().from(cashSessions).where(and(eq(cashSessions.id, sessionId), eq(cashSessions.shopId, shopId), eq(cashSessions.userId, userId), eq(cashSessions.state, "open"))).limit(1);
  if (!rows.length) throw new Error("Aucune caisse ouverte à clôturer.");
  const summary = await getCashSummary(shopId, sessionId);
  const receivedCash = summary.find(line => line.method === "cash")?.amountFcfa ?? 0;
  const expectedCash = rows[0].openingCashFcfa + receivedCash;
  const differenceFcfa = countedCashFcfa - expectedCash;
  if (differenceFcfa !== 0 && !differenceReason?.trim()) throw new Error("Indiquez le motif de l’écart de caisse.");
  await db.update(cashSessions).set({ state: "closed", countedCashFcfa, differenceFcfa, differenceReason: differenceReason?.trim() || null, closedAt: new Date() })
    .where(and(eq(cashSessions.id, sessionId), eq(cashSessions.shopId, shopId), eq(cashSessions.userId, userId), eq(cashSessions.state, "open")));
  return { expectedCash, countedCashFcfa, differenceFcfa, summary };
}

export async function createSale(args: {
  shopId: string; userId: number; idempotencyKey: string; receiptNo: string; customerName?: string;
  discountFcfa: number; items: { productId: string; quantity: string; unitId?: string; unitPriceFcfa: number }[];
  payments: (PaymentInput & { idempotencyKey: string })[];
}) {
  const db = await dbOrThrow();
  const oldSale = await db.select().from(sales).where(and(eq(sales.shopId, args.shopId), eq(sales.idempotencyKey, args.idempotencyKey))).limit(1);
  if (oldSale.length) {
    const [paid] = await db.select({ amount: sum(paymentMovements.amountFcfa) }).from(paymentMovements)
      .where(and(eq(paymentMovements.shopId, args.shopId), eq(paymentMovements.saleId, oldSale[0].id)));
    const { id, receiptNo, totalFcfa } = oldSale[0];
    const paidFcfa = number(paid?.amount);
    return { id, receiptNo, totalFcfa, paidFcfa, creditFcfa: totalFcfa - paidFcfa, replayed: true };
  }
  if (!args.items.length) throw new Error("Ajoutez au moins un article au panier.");
  return db.transaction(async tx => {
    const normalized: { productId: string; productName: string; quantity: number; quantityBase: number; unitName: string; unitPriceFcfa: number; lineTotalFcfa: number; minimumUnitPriceFcfa: number | null }[] = [];
    for (const item of args.items) {
      const quantity = parseQuantity(item.quantity);
      const found = await tx.select().from(products).where(and(eq(products.id, item.productId), eq(products.shopId, args.shopId), eq(products.active, true))).limit(1);
      if (!found.length) throw new Error("Un article du panier est indisponible.");
      const product = found[0];
      let unitName = product.baseUnit;
      let baseQtyPerUnit = 1;
      if (item.unitId) {
        const unit = await tx.select().from(productUnits).where(and(eq(productUnits.id, item.unitId), eq(productUnits.productId, product.id), eq(productUnits.shopId, args.shopId))).limit(1);
        if (!unit.length) throw new Error("Unité de vente invalide.");
        unitName = unit[0].unitName;
        baseQtyPerUnit = number(unit[0].baseQtyPerUnit);
      }
      assertAbovePriceFloor(item.unitPriceFcfa, product.minimumPriceFcfa, baseQtyPerUnit);
      normalized.push({ productId: product.id, productName: product.name, quantity, quantityBase: Number((quantity * baseQtyPerUnit).toFixed(3)), unitName, unitPriceFcfa: item.unitPriceFcfa, lineTotalFcfa: calculateLineTotal(quantity, item.unitPriceFcfa), minimumUnitPriceFcfa: product.minimumPriceFcfa === null ? null : Math.round(product.minimumPriceFcfa * baseQtyPerUnit) });
    }
    const subtotalFcfa = normalized.reduce((sum, line) => sum + line.lineTotalFcfa, 0);
    const minimumTotalFcfa = normalized.reduce((sum, line) => sum + (line.minimumUnitPriceFcfa === null ? 0 : calculateLineTotal(line.quantity, line.minimumUnitPriceFcfa)), 0);
    if (args.discountFcfa > subtotalFcfa - minimumTotalFcfa) throw new Error("La remise ferait passer la vente sous le prix plancher d’un ou plusieurs articles.");
    const amounts = validateSaleAmounts({ subtotalFcfa, discountFcfa: args.discountFcfa, payments: args.payments });
    if (amounts.creditFcfa > 0 && !args.customerName?.trim()) throw new Error("Indiquez le client pour une vente à crédit.");
    const opened = await tx.select({ id: cashSessions.id }).from(cashSessions)
      .where(and(eq(cashSessions.shopId, args.shopId), eq(cashSessions.userId, args.userId), eq(cashSessions.state, "open"))).limit(1);
    if (!opened.length) throw new Error("Ouvrez votre caisse avant de valider une vente.");
    const saleId = uuid();
    const now = new Date();
    await tx.insert(sales).values({
      id: saleId, shopId: args.shopId, sellerUserId: args.userId, cashSessionId: opened[0]?.id ?? null,
      receiptNo: args.receiptNo, idempotencyKey: args.idempotencyKey, status: "completed",
      customerName: args.customerName?.trim() || null, subtotalFcfa, discountFcfa: args.discountFcfa,
      totalFcfa: amounts.totalFcfa, createdAt: now,
    });
    for (const line of normalized) {
      const itemId = uuid();
      await tx.insert(saleItems).values({
        id: itemId, shopId: args.shopId, saleId, productId: line.productId, productName: line.productName,
        quantity: String(line.quantity), unitName: line.unitName, quantityBase: String(line.quantityBase),
        unitPriceFcfa: line.unitPriceFcfa, lineTotalFcfa: line.lineTotalFcfa,
      });
      await tx.insert(stockMovements).values({
        id: uuid(), shopId: args.shopId, productId: line.productId, actorUserId: args.userId,
        movementType: "sale", quantityBase: String(-line.quantityBase), sourceType: "sale", sourceId: saleId,
        reason: null, idempotencyKey: itemId, occurredAt: now,
      });
    }
    for (const payment of args.payments) {
      await tx.insert(paymentMovements).values({
        id: uuid(), shopId: args.shopId, saleId, actorUserId: args.userId, method: payment.method,
        amountFcfa: payment.amountFcfa, reference: payment.reference?.trim() || null,
        idempotencyKey: payment.idempotencyKey, createdAt: now,
      });
    }
    return { id: saleId, receiptNo: args.receiptNo, totalFcfa: amounts.totalFcfa, paidFcfa: amounts.paidFcfa, creditFcfa: amounts.creditFcfa, replayed: false };
  });
}
