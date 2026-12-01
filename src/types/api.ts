export interface CountItem {
  code: string | null;
  name: string;
  total: number;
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
}
