import { apiGet, apiPatch, apiPost } from "./client";

export type Role = "admin" | "staff" | "so" | "peminta" | "procurement" | "mekanik" | "manager";

export interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface NewUser {
  email: string;
  name: string;
  role: Role;
  password: string;
}

export interface UserPatch {
  name?: string;
  role?: Role;
  is_active?: boolean;
  password?: string;
}

export const listUsers = () => apiGet<{ users: UserRow[] }>("/api/users");

export const createUser = (body: NewUser) =>
  apiPost<{ id: number }>("/api/users", body);

export const updateUser = (id: number, body: UserPatch) =>
  apiPatch<{ ok: boolean }>("/api/users/" + id, body);