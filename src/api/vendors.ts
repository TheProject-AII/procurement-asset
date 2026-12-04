import { apiGet, apiPatch, apiPost } from "./client";

export type VendorStatus = "Active" | "Inactive";

export interface VendorRow {
  id: number;
  code: string | null;
  name: string;
  category: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  npwp: string | null;
  is_pkp: boolean;
  payment_term_days: number | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  status: VendorStatus;
  notes: string | null;
}

export interface VendorInput {
  name: string;
  category: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  npwp: string | null;
  is_pkp: boolean;
  payment_term_days: number | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  status: VendorStatus;
  notes: string | null;
}

export type VendorPatch = Partial<VendorInput>;

const BASE = "/api/vendors";

export const listVendors = () =>
  apiGet<{ categories: string[]; vendors: VendorRow[] }>(BASE);

export const createVendor = (body: VendorInput) =>
  apiPost<{ id: number }>(BASE, body);

export const updateVendor = (id: number, body: VendorPatch) =>
  apiPatch<{ ok: boolean }>(BASE + "/" + id, body);