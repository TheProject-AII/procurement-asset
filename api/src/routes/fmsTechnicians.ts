import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";

export const fmsTechniciansRouter = Router();

const canRead = allowRoles("admin", "manager", "mekanik");
const canWrite = allowRoles("admin");

fmsTechniciansRouter.get("/", canRead, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT t.id, t.employee_id, t.is_active,
            e.nik, COALESCE(e.name, '(karyawan tidak ditemukan)') AS name,
            e.department, e.position
       FROM fms_technicians t
       LEFT JOIN employees e ON e.id = t.employee_id
      ORDER BY t.is_active DESC, name
      LIMIT 500`,
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      employee_id: Number(r.employee_id),
      is_active: Number(r.is_active) === 1,
      nik: (r.nik as string | null) ?? null,
      name: r.name as string,
      department: (r.department as string | null) ?? null,
      position: (r.position as string | null) ?? null,
    })),
  });
});

fmsTechniciansRouter.get("/candidates", canWrite, async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const like = "%" + q + "%";
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT e.id, e.nik, e.name, e.department, e.position
       FROM employees e
      WHERE e.is_active = 1
        AND NOT EXISTS (SELECT 1 FROM fms_technicians t WHERE t.employee_id = e.id)
        AND (? = '' OR e.name LIKE ? OR e.nik LIKE ?)
      ORDER BY e.name
      LIMIT 20`,
    [q, like, like],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      nik: r.nik as string,
      name: r.name as string,
      department: (r.department as string | null) ?? null,
      position: (r.position as string | null) ?? null,
    })),
  });
});

const addSchema = z.object({ employee_id: z.number().int().positive() });

fmsTechniciansRouter.post("/", canWrite, async (req, res) => {
  const parsed = addSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const empId = parsed.data.employee_id;
  const [emp] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM employees WHERE id = ? AND is_active = 1",
    [empId],
  );
  if (emp.length === 0) {
    res.status(404).json({ error: "Karyawan tidak ditemukan atau tidak aktif" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "INSERT INTO fms_technicians (employee_id) VALUES (?)",
      [empId],
    );
    res.status(201).json({ id: Number(r.insertId) });
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Karyawan ini sudah menjadi teknisi" });
      return;
    }
    throw err;
  }
});

const patchSchema = z.object({ is_active: z.boolean() });

fmsTechniciansRouter.patch("/:id", canWrite, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = patchSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const [r] = await pool.query<ResultSetHeader>(
    "UPDATE fms_technicians SET is_active = ? WHERE id = ?",
    [parsed.data.is_active ? 1 : 0, id],
  );
  if (r.affectedRows === 0) {
    res.status(404).json({ error: "Teknisi tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});

fmsTechniciansRouter.delete("/:id", canWrite, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [r] = await pool.query<ResultSetHeader>(
    "DELETE FROM fms_technicians WHERE id = ?",
    [id],
  );
  if (r.affectedRows === 0) {
    res.status(404).json({ error: "Teknisi tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});