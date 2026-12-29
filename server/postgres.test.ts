import { migrate } from "drizzle-orm/node-postgres/migrator";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";
import { closeDb, getDb, getUserById, type PublicUser } from "./db";
import { appRouter } from "./routers";

// Parcours réel sur PostgreSQL. Ignoré sans TEST_DATABASE_URL : utiliser une base dédiée, le test y écrit.
const testUrl = process.env.TEST_DATABASE_URL;

function callerFor(user: PublicUser | null) {
  const cookies = new Map<string, string>();
  const ctx = {
    user,
    req: { secure: false, headers: {} },
    res: {
      cookie: (name: string, value: string) => cookies.set(name, value),
      clearCookie: (name: string) => cookies.delete(name),
    },
  } as unknown as TrpcContext;
  return { api: appRouter.createCaller(ctx), cookies };
}

async function newAccount(name: string) {
  const email = `${randomUUID()}@example.test`;
  const { api, cookies } = callerFor(null);
  await api.auth.register({ name, email, password: "marteau-42" });
  const { verifySessionToken } = await import("./_core/auth");
  const id = await verifySessionToken(cookies.get(COOKIE_NAME));
  const user = await getUserById(id!);
  return { email, user: user!, api: callerFor(user).api };
}

describe.skipIf(!testUrl)("parcours sur PostgreSQL", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", testUrl!);
    vi.stubEnv("SESSION_SECRET", "secret-de-test-suffisamment-long-0123456789");
    await migrate((await getDb())!, { migrationsFolder: "./drizzle" });
  });
  afterAll(async () => { await closeDb(); vi.unstubAllEnvs(); });

  it("inscrit, refuse les doublons et connecte sans exposer l’empreinte", async () => {
    const { email, user } = await newAccount("Awa");
    expect(user).not.toHaveProperty("passwordHash");
    const { api, cookies } = callerFor(null);
    await expect(api.auth.register({ name: "Awa", email: email.toUpperCase(), password: "marteau-42" })).rejects.toThrow(/existe déjà/);
    await expect(api.auth.login({ email, password: "mauvais" })).rejects.toThrow(/incorrect/);
    await expect(api.auth.login({ email: "inconnu@example.test", password: "mauvais" })).rejects.toThrow(/incorrect/);
    expect(cookies.size).toBe(0);
    await api.auth.login({ email, password: "marteau-42" });
    expect(cookies.has(COOKIE_NAME)).toBe(true);
    await api.auth.logout();
    expect(cookies.size).toBe(0);
  });

  it("enchaîne boutique, article, caisse, vente, inventaire et clôture", async () => {
    const { api } = await newAccount("Koffi");
    await api.shop.create({ name: "Quincaillerie Test" });
    const article = { name: "Ciment", category: "Gros œuvre", baseUnit: "sac", salePriceFcfa: 5000, minimumPriceFcfa: 4500, stockAlertQty: 2 };
    const { id } = await api.products.save({ ...article, purchaseCostFcfa: 4000, openingQty: 10.5 });
    // Deuxième enregistrement : passe par l'upsert du coût d'achat.
    await api.products.save({ ...article, id, purchaseCostFcfa: 4100 });
    const { id: sessionId } = await api.cash.open({ openingCashFcfa: 1000 });

    const sale = {
      idempotencyKey: randomUUID(), receiptNo: "T-1", discountFcfa: 0,
      items: [{ productId: id, quantity: "2,5", unitPriceFcfa: 5000 }],
      payments: [{ idempotencyKey: randomUUID(), method: "cash" as const, amountFcfa: 12500 }],
    };
    expect(await api.sales.create(sale)).toMatchObject({ totalFcfa: 12500, creditFcfa: 0, replayed: false });
    expect(await api.sales.create(sale)).toMatchObject({ replayed: true, totalFcfa: 12500, paidFcfa: 12500, creditFcfa: 0 });
    expect((await api.shop.mine())!.products[0].stockQty).toBe(8);

    const credit = { ...sale, idempotencyKey: randomUUID(), payments: [], items: [{ productId: id, quantity: "1", unitPriceFcfa: 5000 }] };
    await expect(api.sales.create({ ...credit, customerName: "  " })).rejects.toThrow(/client/);
    expect((await api.shop.mine())!.products[0].stockQty).toBe(8);

    const { inventoryId } = await api.inventory.start({});
    const { lines } = await api.inventory.details({ inventoryId });
    expect(lines[0].expectedQtyBase).toBe(8);
    await api.inventory.count({ inventoryId, lineId: lines[0].id, countedQty: 7.25, reason: "Sac percé" });
    expect(await api.inventory.validate({ inventoryId })).toEqual({ alreadyValidated: false, adjustedLines: 1 });
    expect(await api.inventory.validate({ inventoryId })).toEqual({ alreadyValidated: true });
    expect((await api.shop.mine())!.products[0].stockQty).toBe(7.25);

    expect(await api.cash.close({ sessionId, countedCashFcfa: 13500 })).toMatchObject({ expectedCash: 13500, differenceFcfa: 0 });
  });

  it("isole les boutiques entre comptes", async () => {
    const first = await newAccount("Afi");
    const second = await newAccount("Bio");
    await first.api.shop.create({ name: "Boutique A" });
    await second.api.shop.create({ name: "Boutique B" });
    const base = { name: "Clou", category: "Divers", baseUnit: "kg", salePriceFcfa: 1000, stockAlertQty: 0 };
    const { id } = await first.api.products.save(base);
    expect((await second.api.shop.mine())!.products).toHaveLength(0);
    await expect(second.api.products.save({ ...base, id })).rejects.toThrow(/introuvable/);
  });
});
