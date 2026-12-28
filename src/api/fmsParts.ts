import { apiGet, apiPatch, apiPost } from "./client";

export type PartKind = "sparepart" | "material";
export type PartKondisi = "new" | "refurbished";

export interface Part {
  id: number;
  part_no: string | null;
  name: string;
  kind: PartKind;
  kondisi: PartKondisi;
  unit: string;
  qty: number;
  min_stock: number;
  unit_price: number | null;
  note: string | null;
  is_active: boolean;
}

export interface PartBase {
  part_no: string | null;
  name: string;
  kind: PartKind;
  kondisi: PartKondisi;
  unit: string;
  min_stock: number;
  unit_price: number | null;
  note: string | null;
}

export type PartCreate = PartBase & { qty: number };
export type PartPatch = Partial<PartBase> & { is_active?: boolean };

export const listParts = () => apiGet<{ data: Part[] }>("/api/fms/parts");

export const createPart = (body: PartCreate) =>
  apiPost<{ id: number }>("/api/fms/parts", body);

export const updatePart = (id: number, body: PartPatch) =>
  apiPatch<{ ok: boolean }>("/api/fms/parts/" + id, body);

export const listPartUnits = () => apiGet<{ data: string[] }>("/api/fms/parts/units");
