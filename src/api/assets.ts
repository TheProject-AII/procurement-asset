import { apiGet } from "./client";
import type { AssetListItem, AssetListParams, Paginated } from "../types/api";

export function getAssets(params: AssetListParams = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") qs.set(key, String(value));
  }
  const query = qs.toString();
  return apiGet<Paginated<AssetListItem>>(
    `/api/assets${query ? `?${query}` : ""}`,
  );
}
