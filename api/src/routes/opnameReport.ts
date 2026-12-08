import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";

export const opnameReportRouter = Router();

opnameReportRouter.use(allowRoles("admin", "procurement", "so"));

const dateRx = /^\d{4}-\d{2}-\d{2}$/;

const filterSchema = z.object({
  from: z.string().regex(dateRx).optional(),
  to: z.string().regex(dateRx).optional(),
  entity: z.string().trim().length(3).optional(),
  location: z.string().trim().max(100).optional(),
  state: z.enum(["checked", "unchecked", "all"]).optional(),
});

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function period(q: { from?: string; to?: string }) {
  const d = new Date();
  const from = q.from ?? d.getFullYear() + "-01-01";
  const to = q.to ?? d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  return { from, to };
}

const CHECKED_SQL =
  "EXISTS (SELECT 1 FROM asset_opname o WHERE o.asset_id = a.id AND o.checked_at >= ? AND o.checked_at < DATE_ADD(?, INTERVAL 1 DAY))";

const BASE_WHERE = "a.status NOT IN ('Disposed','Lost')";

opnameReportRouter.get("/summary", async (req, res) => {
  const parsed = filterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", issues: parsed.error.issues });
    return;
  }
  const q = parsed.data;
  const { from, to } = period(q);
  let where = BASE_WHERE;
  const wp: string[] = [];
  if (q.entity) {
    where += " AND e.code = ?";
    wp.push(q.entity.toUpperCase());
  }
  const [byLoc] = await pool.query<RowDataPacket[]>(
    `SELECT l.name AS name, COUNT(*) AS total,
            SUM(CASE WHEN ${CHECKED_SQL} THEN 1 ELSE 0 END) AS checked
       FROM assets a
       JOIN locations l ON l.id = a.location_id
       JOIN entities e ON e.id = a.entity_id
      WHERE ${where}
      GROUP BY l.id, l.name
      ORDER BY l.name`,
    [from, to, ...wp],
  );
  const [byEnt] = await pool.query<RowDataPacket[]>(
    `SELECT e.code AS code, e.name AS name, COUNT(*) AS total,
            SUM(CASE WHEN ${CHECKED_SQL} THEN 1 ELSE 0 END) AS checked
       FROM assets a
       JOIN entities e ON e.id = a.entity_id
      WHERE ${where}
      GROUP BY e.id, e.code, e.name
      ORDER BY e.code`,
    [from, to, ...wp],
  );
  const mapLoc = byLoc.map((r) => ({
    name: r.name as string,
    total: Number(r.total),
    checked: Number(r.checked),
  }));
  const mapEnt = byEnt.map((r) => ({
    code: r.code as string,
    name: r.name as string,
    total: Number(r.total),
    checked: Number(r.checked),
  }));
  const total = mapEnt.reduce((s, r) => s + r.total, 0);
  const checked = mapEnt.reduce((s, r) => s + r.checked, 0);
  res.json({
    from,
    to,
    total,
    checked,
    unchecked: total - checked,
    by_location: mapLoc,
    by_entity: mapEnt,
  });
});

opnameReportRouter.get("/assets", async (req, res) => {
  const parsed = filterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", issues: parsed.error.issues });
    return;
  }
  const q = parsed.data;
  const { from, to } = period(q);
  let where = BASE_WHERE;
  const wp: string[] = [];
  if (q.entity) {
    where += " AND e.code = ?";
    wp.push(q.entity.toUpperCase());
  }
  if (q.location) {
    where += " AND l.name = ?";
    wp.push(q.location);
  }
  if (q.state === "checked") where += " AND o.id IS NOT NULL";
  if (q.state === "unchecked") where += " AND o.id IS NULL";
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.asset_code, a.asset_name, e.code AS entity_code,
            d.code AS division_code, l.name AS location,
            o.checked_at, u.name AS by_name, o.changed_fields, o.note
       FROM assets a
       JOIN entities e ON e.id = a.entity_id
       JOIN divisions d ON d.id = a.division_id
       JOIN locations l ON l.id = a.location_id
       LEFT JOIN asset_opname o ON o.id = (
              SELECT MAX(o2.id) FROM asset_opname o2
               WHERE o2.asset_id = a.id
                 AND o2.checked_at >= ?
                 AND o2.checked_at < DATE_ADD(?, INTERVAL 1 DAY))
       LEFT JOIN users u ON u.id = o.user_id
      WHERE ${where}
      ORDER BY l.name, a.asset_code
      LIMIT 5000`,
    [from, to, ...wp],
  );
  res.json({
    from,
    to,
    data: rows.map((r) => ({
      asset_code: r.asset_code as string,
      asset_name: r.asset_name as string,
      entity_code: r.entity_code as string,
      division_code: r.division_code as string,
      location: r.location as string,
      checked_at: r.checked_at as string | null,
      by_name: r.by_name as string | null,
      changed_fields: r.changed_fields as string | null,
      note: r.note as string | null,
    })),
  });
});

opnameReportRouter.get("/asset/:code", async (req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT o.id, o.checked_at, u.name AS by_name, o.changed_fields, o.note
       FROM asset_opname o
       JOIN assets a ON a.id = o.asset_id
       LEFT JOIN users u ON u.id = o.user_id
      WHERE a.asset_code = ?
      ORDER BY o.id DESC
      LIMIT 100`,
    [req.params.code],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      checked_at: r.checked_at as string,
      by_name: r.by_name as string | null,
      changed_fields: r.changed_fields as string | null,
      note: r.note as string | null,
    })),
  });
});