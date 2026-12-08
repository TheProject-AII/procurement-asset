import { apiGet, apiPatch, apiPost } from "./client";

export type PrStatus =
  | "submitted"
  | "checking"
  | "revision"
  | "to_finance"
  | "awaiting_director"
  | "approved"
  | "purchased"
  | "received"
  | "cancelled";

export type PrItemType = "asset" | "consumable";

export interface PrMaster {
  entities: { id: number; code: string; name: string }[];
  sites: string[];
  units: string[];
  divisions: { id: number; code: string; name: string }[];
}

export interface PrItemInput {
  item_name: string;
  item_type: PrItemType;
  qty: number;
  unit: string;
  est_price: number | null;
  note: string | null;
}

export interface PrInput {
  entity_id: number;
  site: string;
  division_id: number;
  needed_date: string | null;
  reason: string | null;
  items: PrItemInput[];
}

export interface PrListItem {
  id: number;
  code: string;
  site: string;
  status: PrStatus;
  status_note: string | null;
  needed_date: string | null;
  created_at: string;
  updated_at: string;
  requester_name: string;
  division: string | null;
  item_count: number;
  est_total: number;
}

export interface PrDetail {
  id: number;
  code: string;
  site: string;
  division_id: number | null;
  division_code: string | null;
  entity_code: string | null;
  entity_name: string | null;
  division_name: string | null;
  needed_date: string | null;
  reason: string | null;
  status: PrStatus;
  status_note: string | null;
  funding_mode: "advance" | "reimburse" | null;
  funding_done: boolean;
  created_at: string;
  updated_at: string;
  requester_name: string;
  items: {
    id: number;
    item_name: string;
    item_type: PrItemType;
    qty: number;
    unit: string;
    est_price: number | null;
    note: string | null;
  }[];
  history: {
    id: number;
    from_status: string | null;
    to_status: string;
    note: string | null;
    changed_at: string;
    changed_by_name: string;
  }[];
}

const BASE = "/api/pr";

export const getPrMaster = () => apiGet<PrMaster>(BASE + "/master");

export const getPrSuggestions = () =>
  apiGet<{ names: string[] }>(BASE + "/suggestions");

export const createPr = (body: PrInput) =>
  apiPost<{ id: number; code: string }>(BASE, body);

export const listPr = () => apiGet<{ data: PrListItem[] }>(BASE);

export const getPr = (id: number) => apiGet<PrDetail>(BASE + "/" + id);
export const receivePr = (id: number) =>
  apiPost<{ ok: boolean; stock_items: number }>(BASE + "/" + id + "/receive");

export type PrAdminItem = {
  id: number;
  code: string;
  site: string;
  status: PrStatus;
  status_note: string | null;
  funding_mode: "advance" | "reimburse" | null;
  funding_done: boolean;
  needed_date: string | null;
  created_at: string;
  updated_at: string;
  requester_name: string;
  division: string | null;
  item_count: number;
  est_total: number;
  asset_qty: number;
  asset_done: number;
};

const ADMIN_BASE = "/api/pr-admin";

export const listPrAdmin = (status?: string) =>
  apiGet<{ data: PrAdminItem[] }>(
    ADMIN_BASE + (status ? "?status=" + encodeURIComponent(status) : ""),
  );

export const setPrStatus = (id: number, status: PrStatus, note: string | null) =>
  apiPatch<{ ok: boolean }>(ADMIN_BASE + "/" + id + "/status", { status, note });

export const setPrFunding = (
  id: number,
  body: { funding_mode?: "advance" | "reimburse" | null; funding_done?: boolean },
) => apiPatch<{ ok: boolean }>(ADMIN_BASE + "/" + id + "/funding", body);

export interface PrAssetsInfo {
  pr: {
    id: number;
    code: string;
    status: string;
    site: string;
    entity_code: string;
    division_code: string | null;
  };
  items: {
    id: number;
    item_name: string;
    qty: number;
    est_price: number | null;
    assets: { id: number; asset_code: string }[];
  }[];
}

export const getPrAssets = (id: number) =>
  apiGet<PrAssetsInfo>(BASE + "/" + id + "/assets");
