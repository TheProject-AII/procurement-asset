import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";

export const COOKIE_NAME = "prime_session";
const SESSION_HOURS = 12;

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "staff" | "so" | "peminta" | "procurement" | "mekanik" | "manager";
}

function getSecret(): Uint8Array {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) {
    throw new Error("JWT_SECRET wajib diisi (minimal 32 karakter)");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(getSecret());
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: SESSION_HOURS * 60 * 60 * 1000,
  path: "/",
};

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: "Belum login" });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, getSecret());
    res.locals.user = {
      id: Number(payload.sub),
      email: payload.email as string,
      name: payload.name as string,
      role: payload.role as SessionUser["role"],
    } satisfies SessionUser;
    next();
  } catch {
    res.status(401).json({ error: "Sesi tidak valid atau sudah habis" });
  }
}
