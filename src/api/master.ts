import { apiGet, apiPost } from "./client";

export interface MasterData {
  entities: { code: string; name: string }[];
  categories: { code: string; name: string; default_useful_life_years: number }[];
  divisions: { code: string; name: string }[];
  locations: { name: string }[];
  brands: string[];
}

export interface NewAsset {
  entity: string;
  category: string;
  division: string;
  location: string;
  asset_name: string;
  brand?: string;
  model?: string;
  serial_number?: string;
  user_pic?: string;
  employee_id?: number;
  purchase_date?: string;
  purchase_price?: number;
  useful_life_years?: number;
  status?: string;
  asset_condition?: string;
  remarks?: string;
}

export interface Employee {
  id: number;
  nik: string;
  name: string;
  department: string | null;
  position: string | null;
}

export const getMaster = () => apiGet<MasterData>("/api/assets/master");

export const createAsset = (body: NewAsset) =>
  apiPost<{ asset_code: string }>("/api/assets", body);

export const searchEmployees = (q: string) =>
  apiGet<{ data: Employee[] }>(
    "/api/assets/employees?q=" + encodeURIComponent(q),
  ).then((r) => r.data);
