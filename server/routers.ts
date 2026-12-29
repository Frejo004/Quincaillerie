import { COOKIE_NAME, MIN_PASSWORD_LENGTH } from "@shared/const";
import { hashPassword, startSession, verifyPassword } from "./_core/auth";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createUser, getUserByEmail, touchLastSignedIn } from "./db";
import * as business from "./quincaillerie";

const emailInput = z.string().trim().toLowerCase().max(320).pipe(z.email());

/** Une erreur SQL contient la requête et ses paramètres : ne jamais la renvoyer au navigateur. */
async function hideDbError<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    console.error("[Auth] Erreur de base de données :", (error as { cause?: { message?: string } }).cause?.message ?? "inconnue");
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "La base de données ne répond pas. Réessayez dans un instant." });
  }
}

async function requireMembership(userId: number, allowed?: business.ShopRole[]) {
  const membership = await business.getMembership(userId);
  if (!membership) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Créez d’abord votre boutique pour continuer." });
  if (allowed && !allowed.includes(membership.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Cette action est réservée au gérant." });
  }
  return membership;
}

const fcfa = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const quantity = z.string().regex(/^\d+(?:[.,]\d{1,3})?$/);

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    register: publicProcedure.input(z.object({
      name: z.string().trim().min(2).max(120), email: emailInput, password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
    })).mutation(async ({ ctx, input }) => {
      const passwordHash = await hashPassword(input.password);
      const user = await hideDbError(createUser({ name: input.name, email: input.email, passwordHash }));
      if (!user) throw new TRPCError({ code: "CONFLICT", message: "Un compte existe déjà avec cette adresse e-mail." });
      await startSession(ctx.req, ctx.res, user.id);
      return { success: true } as const;
    }),
    login: publicProcedure.input(z.object({ email: emailInput, password: z.string().min(1).max(200) })).mutation(async ({ ctx, input }) => {
      const user = await hideDbError(getUserByEmail(input.email));
      const valid = await verifyPassword(input.password, user?.passwordHash);
      if (!user || !valid) throw new TRPCError({ code: "UNAUTHORIZED", message: "Adresse e-mail ou mot de passe incorrect." });
      await hideDbError(touchLastSignedIn(user.id));
      await startSession(ctx.req, ctx.res, user.id);
      return { success: true } as const;
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, cookieOptions);
      return { success: true } as const;
    }),
  }),
  shop: router({
    mine: protectedProcedure.query(({ ctx }) => business.getWorkspace(ctx.user.id)),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(180) })).mutation(({ ctx, input }) =>
      business.createShop(ctx.user.id, input.name)),
  }),
  products: router({
    save: protectedProcedure.input(z.object({
      id: z.string().uuid().optional(), name: z.string().trim().min(1).max(180),
      sku: z.string().max(80).optional(), barcode: z.string().max(100).optional(),
      category: z.string().trim().min(1).max(80), baseUnit: z.string().trim().min(1).max(40),
      salePriceFcfa: fcfa, minimumPriceFcfa: fcfa.optional(), stockAlertQty: z.number().min(0).max(1_000_000),
      purchaseCostFcfa: fcfa.optional(), openingQty: z.number().min(0).max(1_000_000).optional(),
    })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager"]);
      return business.saveProduct({ ...input, shopId: membership.shopId, userId: ctx.user.id });
    }),
  }),
  inventory: router({
    details: protectedProcedure.input(z.object({ inventoryId: z.string().uuid() })).query(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager"]);
      return business.getInventoryDetails(membership.shopId, input.inventoryId);
    }),
    start: protectedProcedure.input(z.object({ note: z.string().max(500).optional() })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager"]);
      return business.startInventory(membership.shopId, ctx.user.id, input.note);
    }),
    count: protectedProcedure.input(z.object({ inventoryId: z.string().uuid(), lineId: z.string().uuid(), countedQty: z.number().min(0).max(1_000_000), reason: z.string().max(500).optional() })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager"]);
      return business.recordInventoryCount(membership.shopId, input.inventoryId, input.lineId, ctx.user.id, input.countedQty, input.reason);
    }),
    validate: protectedProcedure.input(z.object({ inventoryId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager"]);
      return business.validateInventory(membership.shopId, input.inventoryId, ctx.user.id);
    }),
  }),
  sales: router({
    create: protectedProcedure.input(z.object({
      idempotencyKey: z.string().uuid(), receiptNo: z.string().min(1).max(80), customerName: z.string().max(180).optional(),
      discountFcfa: fcfa,
      items: z.array(z.object({ productId: z.string().uuid(), quantity, unitId: z.string().uuid().optional(), unitPriceFcfa: fcfa })).min(1).max(100),
      payments: z.array(z.object({
        idempotencyKey: z.string().uuid(), method: z.enum(["cash", "mobile_money", "bank_transfer", "cheque"]),
        amountFcfa: fcfa, reference: z.string().max(120).optional(),
      })).max(8),
    })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager", "seller"]);
      return business.createSale({ ...input, shopId: membership.shopId, userId: ctx.user.id });
    }),
  }),
  cash: router({
    summary: protectedProcedure.input(z.object({ sessionId: z.string().uuid() })).query(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id);
      return business.getCashSummary(membership.shopId, input.sessionId);
    }),
    open: protectedProcedure.input(z.object({ openingCashFcfa: fcfa })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager", "seller"]);
      return business.openCash(membership.shopId, ctx.user.id, input.openingCashFcfa);
    }),
    close: protectedProcedure.input(z.object({ sessionId: z.string().uuid(), countedCashFcfa: fcfa, differenceReason: z.string().max(500).optional() })).mutation(async ({ ctx, input }) => {
      const membership = await requireMembership(ctx.user.id, ["manager", "seller"]);
      return business.closeCash(membership.shopId, input.sessionId, ctx.user.id, input.countedCashFcfa, input.differenceReason);
    }),
  }),
});

export type AppRouter = typeof appRouter;
