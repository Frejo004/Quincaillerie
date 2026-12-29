import type { CookieOptions, Request } from "express";

export function getSessionCookieOptions(req: Request): CookieOptions {
  // En local l'application est servie en HTTP : un cookie Secure serait refusé.
  return { httpOnly: true, path: "/", sameSite: "lax", secure: req.secure };
}
