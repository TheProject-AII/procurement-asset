import { apiGet } from "./client";

export interface PublicAsset {
  asset_code: string;
  asset_name: string;
  serial_number: string | null;
  status: string;
  entity: string;
  category: string;
  location: string | null;
}

export const getPublicAsset = (code: string) =>
  apiGet<PublicAsset>("/api/public/assets/" + encodeURIComponent(code));
