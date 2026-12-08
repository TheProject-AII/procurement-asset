import { apiGet, apiPost } from "./client";

export interface StockItem {
  id: number;
  entity_id: number;
  entity_code: string;
  entity_name: string;
  site: string;
  item_name: string;
  unit: string;
  qty: number;
  updated_at: string;
}

export interface StockMove {
  id: number;
  move_type: "in" | "out" | "adjust";
  change_qty: number;
  note: string | null;
  created_at: string;
  by_name: string | null;
  ref_code: string | null;
}

export const listStock = () => apiGet<{ data: StockItem[] }>("/api/stock");

export const listStockMoves = (id: number) =>
  apiGet<{ data: StockMove[] }>("/api/stock/" + id + "/movements");

export const reduceStock = (id: number, qty: number, note?: string) =>
  apiPost<{ ok: boolean; qty: number }>("/api/stock/" + id + "/use", {
    qty,
    note: note ?? null,
  });
