import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { PublicUser } from "../db";
import { authenticateRequest } from "./auth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: PublicUser | null;
};

export async function createContext({ req, res }: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: PublicUser | null = null;
  try {
    user = await authenticateRequest(req);
  } catch (error) {
    // Les procédures publiques restent accessibles si la base ne répond pas.
    console.error("[Auth] Lecture de la session impossible :", error);
  }
  return { req, res, user };
}
