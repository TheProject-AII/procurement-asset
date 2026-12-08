import { apiDelete, apiGet, apiPatch } from "./client";

export interface AssetDetail {
  asset_code: string;
  code_provisional: number;
  asset_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  entity: string;
  category_name: string;
  category: string;
  division: string;
  location: string;
  user_pic: string | null;
  purchase_date: string | null;
  purchase_price: number | string | null;
  useful_life_years: number;
  status: string;
  asset_condition: string;
  remarks: string | null;
}

export interface UpdateAsset {
  asset_name?: string;
  brand?: string | null;
  model?: string | null;
  serial_number?: string | null;
  user_pic?: string | null;
  employee_id?: number | null;
  purchase_date?: string | null;
  purchase_price?: number | null;
  useful_life_years?: number;
  status?: string;
  asset_condition?: string;
  remarks?: string | null;
  division?: string;
  location?: string;
  entity?: string;
  category?: string;
}

export async function getAssetDetail(code: string): Promise<AssetDetail> {
  const r = await apiGet<AssetDetail | { asset: AssetDetail }>(
    "/api/assets/" + encodeURIComponent(code),
  );
  return "asset" in r ? r.asset : r;
}

export const updateAsset = (code: string, body: UpdateAsset) =>
  apiPatch<{ asset_code: string; code_changed: boolean }>(
    "/api/assets/" + encodeURIComponent(code),
    body,
  );

export const deleteAsset = (code: string) =>
  apiDelete<{ ok: boolean; asset_code: string }>(
    "/api/assets/" + encodeURIComponent(code),
  );
