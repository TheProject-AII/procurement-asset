import { apiGet } from "./client";

export interface VehicleSummary {
  total: number;
  active: number;
  overdue: number;
  soon: number;
  missing: number;
  by_pool: { name: string; total: number }[];
  by_owner: { name: string; total: number }[];
  by_year: { name: string; total: number }[];
  due_list: {
    id: number;
    plate_number: string;
    model: string | null;
    kind: string;
    due: string;
    days_left: number;
  }[];
}

export const getVehicleSummary = () => apiGet<VehicleSummary>("/api/dashboard/vehicles");
