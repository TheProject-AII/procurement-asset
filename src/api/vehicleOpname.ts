import { apiGet, apiPost } from "./client";

export interface VehicleCheckInfo {
  id: number;
  plate_number: string;
  vin: string;
  model: string | null;
  model_year: number | null;
  color: string | null;
  vehicle_type: string | null;
  pool_location: string | null;
  status: string;
  last_checked: string | null;
}

export interface VehicleOpnameLog {
  id: number;
  checked_at: string;
  by_name: string | null;
  changed_fields: string | null;
  note: string | null;
}

export const getVehicleByPlate = (plate: string) =>
  apiGet<VehicleCheckInfo>("/api/vehicles/plate/" + encodeURIComponent(plate));

export const listVehicleOpname = (id: number) =>
  apiGet<{ data: VehicleOpnameLog[] }>("/api/vehicles/" + id + "/opname");

export const recordVehicleOpname = (id: number, changed: string[], note: string | null) =>
  apiPost<{ ok: boolean }>("/api/vehicles/" + id + "/opname", { changed, note });

export interface VehicleOpnameSummary {
  from: string;
  to: string;
  total: number;
  checked: number;
  unchecked: number;
  by_location: { name: string; total: number; checked: number }[];
}

export interface VehicleOpnameRow {
  id: number;
  plate_number: string;
  model: string | null;
  model_year: number | null;
  status: string;
  location: string;
  checked_at: string | null;
  by_name: string | null;
  changed_fields: string | null;
  note: string | null;
}

export interface VehicleOpnameFilter {
  from: string;
  to: string;
  location?: string;
  state?: "checked" | "unchecked" | "all";
}

function vqs(f: VehicleOpnameFilter): string {
  const p = new URLSearchParams();
  p.set("from", f.from);
  p.set("to", f.to);
  if (f.location) p.set("location", f.location);
  if (f.state && f.state !== "all") p.set("state", f.state);
  return "?" + p.toString();
}

export const getVehicleOpnameSummary = (f: VehicleOpnameFilter) =>
  apiGet<VehicleOpnameSummary>("/api/opname-report/vehicles/summary" + vqs(f));

export const listVehicleOpnameRows = (f: VehicleOpnameFilter) =>
  apiGet<{ from: string; to: string; data: VehicleOpnameRow[] }>(
    "/api/opname-report/vehicles/list" + vqs(f),
  );