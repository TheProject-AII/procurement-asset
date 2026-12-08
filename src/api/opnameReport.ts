import { apiGet } from "./client";

export interface OpnameFilter {
  from?: string;
  to?: string;
  entity?: string;
  location?: string;
  state?: "checked" | "unchecked" | "all";
}

export interface OpnameGroup {
  name: string;
  total: number;
  checked: number;
}

export interface OpnameSummary {
  from: string;
  to: string;
  total: number;
  checked: number;
  unchecked: number;
  by_location: OpnameGroup[];
  by_entity: (OpnameGroup & { code: string })[];
}

export interface OpnameAssetRow {
  asset_code: string;
  asset_name: string;
  entity_code: string;
  division_code: string;
  location: string;
  checked_at: string | null;
  by_name: string | null;
  changed_fields: string | null;
  note: string | null;
}

export interface OpnameLogRow {
  id: number;
  checked_at: string;
  by_name: string | null;
  changed_fields: string | null;
  note: string | null;
}

function qs(f: OpnameFilter): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v) p.set(k, String(v));
  }
  const s = p.toString();
  return s ? "?" + s : "";
}

export const getOpnameSummary = (f: OpnameFilter = {}) =>
  apiGet<OpnameSummary>("/api/opname-report/summary" + qs(f));

export const listOpnameAssets = (f: OpnameFilter = {}) =>
  apiGet<{ from: string; to: string; data: OpnameAssetRow[] }>(
    "/api/opname-report/assets" + qs(f),
  );

export const listAssetOpname = (code: string) =>
  apiGet<{ data: OpnameLogRow[] }>(
    "/api/opname-report/asset/" + encodeURIComponent(code),
  );