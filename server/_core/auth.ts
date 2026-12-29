import { COOKIE_NAME, SESSION_MS } from "@shared/const";
import { parse as parseCookies } from "cookie";
import type { Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getUserById, type PublicUser } from "../db";
import { getSessionCookieOptions } from "./cookies";
import { ENV } from "./env";

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const KEY_LENGTH = 64;

/** Format stocké : `<sel hex>:<empreinte hex>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  // Compte inconnu : on calcule quand même pour ne pas révéler son absence par le temps de réponse.
  const [salt = "", expectedHex = ""] = (stored ?? "").split(":");
  const key = await scryptAsync(password, Buffer.from(salt, "hex"), KEY_LENGTH);
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === KEY_LENGTH && timingSafeEqual(key, expected);
}

function sessionKey(): Uint8Array {
  if (ENV.sessionSecret.length < 32) throw new Error("SESSION_SECRET n’est pas configuré.");
  return new TextEncoder().encode(ENV.sessionSecret);
}

export async function createSessionToken(userId: number): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(Math.floor((Date.now() + SESSION_MS) / 1000))
    .sign(sessionKey());
}

/** Renvoie l'identifiant du compte, ou null si le jeton est absent, expiré ou falsifié. */
export async function verifySessionToken(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] });
    const userId = Number(payload.sub);
    return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
}

export async function startSession(req: Request, res: Response, userId: number) {
  const token = await createSessionToken(userId);
  res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: SESSION_MS });
}

export async function authenticateRequest(req: Request): Promise<PublicUser | null> {
  const userId = await verifySessionToken(parseCookies(req.headers.cookie ?? "")[COOKIE_NAME]);
  return userId === null ? null : getUserById(userId);
}
