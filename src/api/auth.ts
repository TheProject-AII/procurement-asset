import { apiGet, apiPost } from "./client";
import type { AuthUser } from "../types/api";

export const login = (email: string, password: string) =>
  apiPost<{ user: AuthUser }>("/api/auth/login", { email, password });

export const logout = () => apiPost<{ ok: boolean }>("/api/auth/logout");

export const getMe = () => apiGet<{ user: AuthUser }>("/api/auth/me");
