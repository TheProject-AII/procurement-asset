import pg from "pg";
import { pool } from "./db.js";

type HrisUser = {
  id: number;
  nik: string;
  name: string;
  company_email: string | null;
  department: string | null;
  position: string | null;
  company_id: number | null;
  status: boolean | null;
};

async function main() {
  const host = process.env.HRIS_PG_HOST;
  const database = process.env.HRIS_PG_DATABASE;
  const user = process.env.HRIS_PG_USER;
  const password = process.env.HRIS_PG_PASSWORD;
  if (!host || !database || !user || !password) {
    throw new Error("Env HRIS_PG_* belum lengkap");
  }

  const hris = new pg.Client({
    host,
    port: Number(process.env.HRIS_PG_PORT ?? 5432),
    database,
    user,
    password,
    connectionTimeoutMillis: 8000,
  });
  await hris.connect();
  let users: HrisUser[];
  try {
    const res = await hris.query<HrisUser>(
      `SELECT id, nik, name, company_email, department, position, company_id, status
       FROM users WHERE is_system_account = false ORDER BY id`,
    );
    users = res.rows;
  } finally {
    await hris.end();
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const u of users) {
      await conn.query(
        `INSERT INTO employees
           (hris_user_id, nik, name, email, department, position, hris_company_id, is_active, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           nik = VALUES(nik), name = VALUES(name), email = VALUES(email),
           department = VALUES(department), position = VALUES(position),
           hris_company_id = VALUES(hris_company_id),
           is_active = VALUES(is_active), synced_at = NOW()`,
        [
          u.id,
          u.nik,
          u.name,
          u.company_email,
          u.department,
          u.position,
          u.company_id,
          u.status === false ? 0 : 1,
        ],
      );
    }
    // Karyawan yang sudah tidak ada di HRIS ditandai nonaktif (tidak dihapus)
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await conn.query(
        "UPDATE employees SET is_active = 0 WHERE hris_user_id NOT IN (?)",
        [ids],
      );
    }
    await conn.commit();
    const active = users.filter((u) => u.status !== false).length;
    console.log(`Sinkron selesai: ${users.length} karyawan (${active} aktif).`);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
