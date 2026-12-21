import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export type VehicleStatus = "Active" | "Non-Active" | "Lost" | "Sold" | "Disposed";

export interface VehicleRow {
  id: number;
  plate_number: string;
  vin: string;
  engine_number: string;
  owner: string | null;
  bpkb_holder: string | null;
  bpkb_no: string | null;
  vehicle_type: string | null;
  model: string | null;
  model_year: number | null;
  color: string | null;
  pool_location: string | null;
  status: VehicleStatus;
  stnk_expiry_5y: string | null;
  tax_expiry: string | null;
  notes: string | null;
}

export interface VehicleInput {
  plate_number: string;
  vin: string;
  engine_number: string;
  owner: string | null;
  bpkb_holder: string | null;
  bpkb_no: string | null;
  vehicle_type: string | null;
  model: string | null;
  model_year: number | null;
  color: string | null;
  pool_location: string | null;
  status: VehicleStatus;
  stnk_expiry_5y: string | null;
  tax_expiry: string | null;
  notes: string | null;
}

export const listVehicles = () => apiGet<{ data: VehicleRow[] }>("/api/vehicles");
export const listCompanies = () =>
  apiGet<{ data: { id: number; name: string }[] }>("/api/vehicles/companies");
export const createVehicle = (b: VehicleInput) => apiPost<{ id: number }>("/api/vehicles", b);
export const updateVehicle = (id: number, b: VehicleInput) =>
  apiPatch<{ ok: boolean }>("/api/vehicles/" + id, b);
export const deleteVehicle = (id: number) => apiDelete("/api/vehicles/" + id);
