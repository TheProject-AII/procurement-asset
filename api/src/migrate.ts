import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const dir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "migrations",
);

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  multipleStatements: true,
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === "true",
});

await conn.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

const [rows] = await conn.query<mysql.RowDataPacket[]>(
  "SELECT name FROM schema_migrations",
);
const applied = new Set(rows.map((r) => r.name as string));

const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
for (const file of files) {
  if (applied.has(file)) continue;
  const sql = await readFile(path.join(dir, file), "utf8");
  await conn.query(sql);
  await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
  console.log(`Diterapkan: ${file}`);
}

console.log("Migrasi selesai.");
await conn.end();
