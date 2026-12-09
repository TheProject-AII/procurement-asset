import { apiGet } from "./client";

export interface ConsumableSummary {
  total: number;
  request_count: number;
  item_count: number;
  by_month: { month: string; total: number }[];
  by_division: { name: string; total: number }[];
  top_items: { name: string; unit: string; qty: number; total: number }[];
}

export const getConsumableSummary = () =>
  apiGet<ConsumableSummary>("/api/dashboard/consumables");
