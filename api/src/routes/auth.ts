import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import {
  COOKIE_NAME,
  requireAuth,
  sessionCookieOptions,
  signSession,
} from "../auth.js";
import type { SessionUser } from "../auth.js";

export const authRouter = Router();

// Maksimal 10 percobaan login per 15 menit per alamat IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak percobaan login. Coba lagi nanti." },
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(190),
  password: z.string().min(1).max(200),
});

// Hash tiruan supaya waktu respons sama, baik email ada maupun tidak
const DUMMY_HASH = bcrypt.hashSync("dummy-password", 12);

authRouter.post("/login", loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email atau password tidak valid" });
    return;
  }
  const { email, password } = parsed.data;

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, email, name, password_hash, role, is_active
     FROM users WHERE email = ? LIMIT 1`,
    [email],
  );
  const row = rows[0];
  const ok = await bcrypt.compare(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok || !row.is_active) {
    res.status(401).json({ error: "Email atau password salah" });
    return;
  }

  await pool.query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [
    row.id,
  ]);
  const user: SessionUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
  res.cookie(COOKIE_NAME, await signSession(user), sessionCookieOptions);
  res.json({ user });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, sessionCookieOptions);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (_req, res) => {
  res.json({ user: res.locals.user });
});
