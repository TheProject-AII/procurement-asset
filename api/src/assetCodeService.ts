import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { buildAssetCode } from "./lib/assetCode.js";

export interface Ref {
  id: number;
  code: string;
}

export async function nextAssetCode(
  conn: PoolConnection,
  entity: Ref,
  category: Ref,
  date: Date = new Date(),
): Promise<string> {
  const year = date.getFullYear() % 100;
  const month = date.getMonth() + 1;
  const period = String(year).padStart(2, "0") + String(month).padStart(2, "0");

  await conn.query(
    `INSERT INTO asset_counters (entity_id, category_id, period, last_seq)
     VALUES (?, ?, ?, LAST_INSERT_ID(1))
     ON DUPLICATE KEY UPDATE last_seq = LAST_INSERT_ID(last_seq + 1)`,
    [entity.id, category.id, period],
  );
  const [rows] = await conn.query<RowDataPacket[]>(
    "SELECT LAST_INSERT_ID() AS seq",
  );

  return buildAssetCode({
    entity: entity.code,
    category: category.code,
    year,
    month,
    sequence: Number(rows[0].seq),
  });
}
