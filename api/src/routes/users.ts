import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import type { SessionUser } from "../auth.js";

export const usersRouter = Router();

// Cek ke database tiap request, jadi perubahan role/penonaktifan langsung berlaku
export async function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  const me = res.locals.user as SessionUser;
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT role, is_active FROM users WHERE id = ?",
    [me.id],
  );
  if (rows.length === 0 || !rows[0].is_active || !["admin", "procurement"].includes(rows[0].role as string)) {
    res
      .status(403)
      .json({ error: "Hanya admin yang boleh mengelola pengguna" });
    return;
  }
  next();
}

usersRouter.use(requireAdmin);

const passwordSchema = z.string().min(10).max(72);

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(190),
  name: z.string().trim().min(1).max(100),
  role: z.enum(["admin", "staff", "so", "peminta", "procurement", "mekanik", "manager"]).default("staff"),
  password: passwordSchema,
});

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    role: z.enum(["admin", "staff", "so", "peminta", "procurement", "mekanik", "manager"]).optional(),
    is_active: z.boolean().optional(),
    password: passwordSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Tidak ada perubahan",
  });

usersRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, email, name, role, is_active, last_login_at, created_at
       FROM users ORDER BY id`,
  );
  res.json({
    users: rows.map((r) => ({
      id: Number(r.id),
      email: r.email as string,
      name: r.name as string,
      role: r.role as string,
      is_active: Number(r.is_active) === 1,
      last_login_at: r.last_login_at as string | null,
      created_at: r.created_at as string,
    })),
  });
});

usersRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Data tidak valid (password minimal 10 karakter)",
      details: parsed.error.issues,
    });
    return;
  }
  const d = parsed.data;
  const hash = await bcrypt.hash(d.password, 12);
  try {
    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)",
      [d.email, d.name, hash, d.role],
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Email itu sudah terdaftar" });
      return;
    }
    throw err;
  }
});

usersRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID pengguna tidak valid" });
    return;
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Data tidak valid (password minimal 10 karakter)",
      details: parsed.error.issues,
    });
    return;
  }
  const d = parsed.data;
  const me = res.locals.user as SessionUser;
  if (id === me.id && (d.is_active === false || (d.role !== undefined && d.role !== "admin" && d.role !== "procurement"))) {
    res.status(400).json({
      error: "Tidak bisa menonaktifkan atau menurunkan akun sendiri",
    });
    return;
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (d.name !== undefined) {
    sets.push("name = ?");
    params.push(d.name);
  }
  if (d.role !== undefined) {
    sets.push("role = ?");
    params.push(d.role);
  }
  if (d.is_active !== undefined) {
    sets.push("is_active = ?");
    params.push(d.is_active ? 1 : 0);
  }
  if (d.password !== undefined) {
    sets.push("password_hash = ?");
    params.push(await bcrypt.hash(d.password, 12));
  }
  const [result] = await pool.query<ResultSetHeader>(
    "UPDATE users SET " + sets.join(", ") + " WHERE id = ?",
    [...params, id],
  );
  if (result.affectedRows === 0) {
    res.status(404).json({ error: "Pengguna tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});