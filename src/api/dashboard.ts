import { apiGet } from "./client";
import type { DashboardSummary } from "../types/api";

export const getDashboardSummary = () =>
  apiGet<DashboardSummary>("/api/dashboard/summary");
