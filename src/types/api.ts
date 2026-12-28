export interface CountItem {
  code: string | null;
  name: string;
  total: number;
}

export interface YearCost {
  year: number;
  total: number;
  count: number;
}

export interface DashboardSummary {
  asset_count: number;
  valued_count: number;
  missing_value_count: number;
  total_purchase_price: number;
  total_book_value: number;
  by_category: CountItem[];
  by_status: CountItem[];
  by_location: CountItem[];
  by_division: CountItem[];
  purchase_by_division: CountItem[];
  purchase_by_year: YearCost[];
}

export type AssetStatus =
  | "Active"
  | "Repair"
  | "Borrowed"
  | "Disposed"
  | "Lost";
export type AssetCondition = "Excellent" | "Good" | "Fair" | "Damaged";

export interface AssetListItem {
  asset_code: string;
  code_provisional: number;
  legacy_asset_id: string | null;
  asset_name: string;
  serial_number: string | null;
  entity: string;
  category: string;
  category_name: string;
  division: string;
  location: string;
  user_pic: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  useful_life_years: number;
  status: AssetStatus;
  asset_condition: AssetCondition;
  created_at: string;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export type AssetSortKey =
  | "asset_code"
  | "asset_name"
  | "serial_number"
  | "entity"
  | "category"
  | "division"
  | "location"
  | "user_pic"
  | "purchase_date"
  | "purchase_price"
  | "status"
  | "asset_condition";

export interface AssetListParams {
  page?: number;
  limit?: number;
  q?: string;
  entity?: string;
  category?: string;
  status?: string;
  location?: string;
  sort?: AssetSortKey;
  dir?: "asc" | "desc";
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "staff" | "so" | "peminta" | "procurement" | "mekanik" | "manager";
}
