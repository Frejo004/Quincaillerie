import type { Request } from "express";
import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, hashPassword, verifyPassword, verifySessionToken } from "./_core/auth";
import { getSessionCookieOptions } from "./_core/cookies";
import { assertEnv } from "./_core/env";

const SECRET = "secret-de-test-suffisamment-long-0123456789";
beforeEach(() => { vi.stubEnv("SESSION_SECRET", SECRET); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("mots de passe", () => {
  it("accepte le bon mot de passe et refuse les autres", async () => {
    const stored = await hashPassword("marteau-42");
    expect(stored).not.toContain("marteau-42");
    expect(await verifyPassword("marteau-42", stored)).toBe(true);
    expect(await verifyPassword("marteau-43", stored)).toBe(false);
    expect(await hashPassword("marteau-42")).not.toBe(stored);
  });

  it("refuse un compte inconnu ou une empreinte illisible", async () => {
    expect(await verifyPassword("x", undefined)).toBe(false);
    expect(await verifyPassword("", ":")).toBe(false);
  });
});

describe("sessions", () => {
  it("relit l’identifiant signé", async () => {
    expect(await verifySessionToken(await createSessionToken(12))).toBe(12);
  });

  it("refuse un jeton absent, falsifié, expiré ou signé avec un autre secret", async () => {
    const token = await createSessionToken(12);
    expect(await verifySessionToken(undefined)).toBeNull();
    expect(await verifySessionToken(`${token.slice(0, -4)}AAAA`)).toBeNull();
    const expired = await new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject("12").setExpirationTime(1).sign(new TextEncoder().encode(SECRET));
    expect(await verifySessionToken(expired)).toBeNull();
    vi.stubEnv("SESSION_SECRET", "un-autre-secret-suffisamment-long-0123456789");
    expect(await verifySessionToken(token)).toBeNull();
  });

  it("ne pose un cookie Secure qu’en HTTPS", () => {
    expect(getSessionCookieOptions({ secure: false } as Request)).toMatchObject({ httpOnly: true, sameSite: "lax", secure: false });
    expect(getSessionCookieOptions({ secure: true } as Request).secure).toBe(true);
  });
});

describe("configuration", () => {
  it("refuse de démarrer sans base ou avec un secret trop court", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(assertEnv).toThrow(/DATABASE_URL/);
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/x");
    expect(assertEnv).not.toThrow();
    vi.stubEnv("SESSION_SECRET", "court");
    expect(assertEnv).toThrow(/SESSION_SECRET/);
  });
});
