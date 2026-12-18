import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";

export const dashboardRouter = Router();

// Nilai residu penyusutan garis lurus (10% dari harga perolehan). Konfirmasi ke bagian keuangan.
const RESIDUAL_RATE = 0.1;

const VALUED = "purchase_price IS NOT NULL AND purchase_date IS NOT NULL";
const ACTIVE = "status NOT IN ('Disposed', 'Lost')";

dashboardRouter.get("/summary", async (_req, res) => {
  const [totals, byCategory, byStatus, byLocation, byDivision, byDivisionCost, byYear] =
    await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS asset_count,
              COALESCE(SUM(CASE WHEN ${VALUED} THEN 1 ELSE 0 END), 0) AS valued_count,
              COALESCE(SUM(CASE WHEN ${VALUED} THEN 0 ELSE 1 END), 0) AS missing_value_count,
              COALESCE(SUM(CASE WHEN ${VALUED} THEN purchase_price END), 0) AS total_purchase_price,
              COALESCE(SUM(CASE WHEN ${VALUED} THEN
                purchase_price - purchase_price * (1 - ?) *
                LEAST(1, GREATEST(0, TIMESTAMPDIFF(MONTH, purchase_date, CURDATE())) / (useful_life_years * 12))
              END), 0) AS total_book_value
       FROM assets WHERE ${ACTIVE}`,
        [RESIDUAL_RATE],
      ),
      pool.query<RowDataPacket[]>(
        `SELECT c.code AS code, c.name AS name, COUNT(*) AS total
       FROM assets a JOIN categories c ON c.id = a.category_id
        WHERE a.${ACTIVE}
       GROUP BY c.id ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT status AS name, COUNT(*) AS total FROM assets GROUP BY status ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT l.name AS name, COUNT(*) AS total
       FROM assets a JOIN locations l ON l.id = a.location_id
       WHERE a.${ACTIVE}
       GROUP BY l.id ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT d.code AS name, COUNT(*) AS total
       FROM assets a JOIN divisions d ON d.id = a.division_id
       WHERE a.${ACTIVE}
       GROUP BY d.id ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT d.code AS name, COALESCE(SUM(a.purchase_price), 0) AS total
       FROM assets a JOIN divisions d ON d.id = a.division_id
       WHERE a.${ACTIVE} AND a.${VALUED}
       GROUP BY d.id ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT YEAR(purchase_date) AS year, COALESCE(SUM(purchase_price), 0) AS total, COUNT(*) AS units
       FROM assets WHERE ${VALUED}
       GROUP BY YEAR(purchase_date) ORDER BY year`,
      ),
    ]);

  const t = totals[0][0];
  const rows = (r: RowDataPacket[]) =>
    r.map((x) => ({
      code: x.code ?? null,
      name: x.name as string,
      total: Number(x.total),
    }));

  res.json({
    asset_count: Number(t.asset_count),
    valued_count: Number(t.valued_count),
    missing_value_count: Number(t.missing_value_count),
    total_purchase_price: Number(t.total_purchase_price),
    total_book_value: Math.round(Number(t.total_book_value)),
    by_category: rows(byCategory[0]),
    by_status: rows(byStatus[0]),
    by_location: rows(byLocation[0]),
    by_division: rows(byDivision[0]),
    purchase_by_division: rows(byDivisionCost[0]),
    purchase_by_year: byYear[0].map((x) => ({
      year: Number(x.year),
      total: Number(x.total),
      count: Number(x.units),
    })),
  });
});

// Pengeluaran barang habis pakai: estimasi harga (qty x est_price) dari permintaan
// berstatus purchased/received. Tanggal = kapan pertama kali dibeli/diterima.
const CONS_FROM = `
  FROM purchase_requests pr
  JOIN purchase_request_items i
    ON i.request_id = pr.id AND i.item_type = 'consumable' AND i.est_price IS NOT NULL
  LEFT JOIN divisions d ON d.id = pr.division_id
  LEFT JOIN (
    SELECT request_id, MIN(changed_at) AS bought_at
      FROM purchase_request_history
     WHERE to_status IN ('purchased', 'received')
     GROUP BY request_id
  ) h ON h.request_id = pr.id
  WHERE pr.status IN ('purchased', 'received')`;

dashboardRouter.get("/consumables", async (_req, res) => {
  try {
    const [totals, byMonth, byDivision, byItem] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(i.qty * i.est_price), 0) AS total,
                COUNT(DISTINCT pr.id) AS request_count,
                COUNT(*) AS item_count ${CONS_FROM}`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(COALESCE(h.bought_at, pr.updated_at), '%Y-%m') AS ym,
                SUM(i.qty * i.est_price) AS total ${CONS_FROM}
          GROUP BY ym ORDER BY ym`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT COALESCE(d.code, '-') AS name, SUM(i.qty * i.est_price) AS total ${CONS_FROM}
          GROUP BY d.id ORDER BY total DESC`,
      ),
      pool.query<RowDataPacket[]>(
        `SELECT i.item_name AS name, i.unit AS unit, SUM(i.qty) AS qty,
                SUM(i.qty * i.est_price) AS total ${CONS_FROM}
          GROUP BY i.item_name, i.unit ORDER BY total DESC LIMIT 10`,
      ),
    ]);
    const t = totals[0][0];
    res.json({
      total: Number(t.total),
      request_count: Number(t.request_count),
      item_count: Number(t.item_count),
      by_month: byMonth[0].slice(-12).map((x) => ({
        month: x.ym as string,
        total: Number(x.total),
      })),
      by_division: byDivision[0].map((x) => ({
        name: x.name as string,
        total: Number(x.total),
      })),
      top_items: byItem[0].map((x) => ({
        name: x.name as string,
        unit: x.unit as string,
        qty: Number(x.qty),
        total: Number(x.total),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat ringkasan habis pakai" });
  }
});

// ---- dashboard kendaraan ----
function jakartaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}
function addDays(d: string, n: number): string {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}

dashboardRouter.get("/vehicles", async (_req, res) => {
  const today = jakartaToday();
  const soonEnd = addDays(today, 30);
  const [stat] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total,
            SUM(status = 'Active') AS active,
            SUM(status = 'Active' AND (tax_expiry < ? OR stnk_expiry_5y < ?)) AS overdue,
            SUM(status = 'Active'
                AND NOT (COALESCE(tax_expiry, '9999-12-31') < ? OR COALESCE(stnk_expiry_5y, '9999-12-31') < ?)
                AND ((tax_expiry BETWEEN ? AND ?) OR (stnk_expiry_5y BETWEEN ? AND ?))) AS soon,
            SUM(status = 'Active' AND (tax_expiry IS NULL OR stnk_expiry_5y IS NULL)) AS missing
       FROM vehicles`,
    [today, today, today, today, today, soonEnd, today, soonEnd],
  );
  const [byPool] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(pool_location, 'Tidak ada lokasi') AS name, COUNT(*) AS total
       FROM vehicles WHERE status = 'Active'
      GROUP BY name ORDER BY total DESC, name`,
  );
  const [byOwner] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(c.name, 'Tanpa owner') AS name, COUNT(*) AS total
       FROM vehicles v LEFT JOIN companies c ON c.id = v.owner_id
      WHERE v.status = 'Active'
      GROUP BY c.id, c.name ORDER BY total DESC, name`,
  );
  const [byYear] = await pool.query<RowDataPacket[]>(
    `SELECT COALESCE(CAST(model_year AS CHAR), 'N/A') AS name, COUNT(*) AS total
       FROM vehicles WHERE status = 'Active'
      GROUP BY model_year ORDER BY model_year`,
  );
  const [due] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM (
        SELECT v.id, v.plate_number, v.model, 'Pajak tahunan' AS kind,
               DATE_FORMAT(v.tax_expiry, '%Y-%m-%d') AS due
          FROM vehicles v WHERE v.status = 'Active' AND v.tax_expiry IS NOT NULL
        UNION ALL
        SELECT v.id, v.plate_number, v.model, 'STNK 5 tahun',
               DATE_FORMAT(v.stnk_expiry_5y, '%Y-%m-%d')
          FROM vehicles v WHERE v.status = 'Active' AND v.stnk_expiry_5y IS NOT NULL
     ) d ORDER BY due ASC LIMIT 10`,
  );
  const s = stat[0] ?? {};
  const rows = (r: RowDataPacket[]) =>
    r.map((x) => ({ name: String(x.name), total: Number(x.total) }));
  res.json({
    total: Number(s.total ?? 0),
    active: Number(s.active ?? 0),
    overdue: Number(s.overdue ?? 0),
    soon: Number(s.soon ?? 0),
    missing: Number(s.missing ?? 0),
    by_pool: rows(byPool),
    by_owner: rows(byOwner),
    by_year: rows(byYear),
    due_list: due.map((x) => ({
      id: Number(x.id),
      plate_number: String(x.plate_number),
      model: x.model == null ? null : String(x.model),
      kind: String(x.kind),
      due: String(x.due),
      days_left: diffDays(String(x.due), today),
    })),
  });
});