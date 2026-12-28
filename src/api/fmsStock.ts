import { apiGet, apiPost } from "./client";
import type { PartKondisi } from "./fmsParts";

export type HistoryAction = "create" | "edit" | "opname" | "in" | "out" | "adjust";

export interface HistoryRow {
  id: number;
  part_id: number;
  name: string;
  part_no: string | null;
  kondisi: PartKondisi;
  unit: string;
  action: HistoryAction;
  qty_before: number | null;
  qty_after: number | null;
  note: string | null;
  user_name: string | null;
  created_at: string;
}

export interface HistoryFilter {
  kondisi?: PartKondisi;
  action?: HistoryAction;
  part_id?: number;
}

export function listHistory(f: HistoryFilter) {
  const qs = new URLSearchParams();
  if (f.kondisi) qs.set("kondisi", f.kondisi);
  if (f.action) qs.set("action", f.action);
  if (f.part_id) qs.set("part_id", String(f.part_id));
  const s = qs.toString();
  return apiGet<{ data: HistoryRow[] }>("/api/fms/stock/history" + (s ? "?" + s : ""));
}

export function submitOpname(body: { items: { part_id: number; counted: number; note: string | null }[] }) {
  return apiPost<{ data: { counted: number; changed: number } }>("/api/fms/stock/opname", body);
}