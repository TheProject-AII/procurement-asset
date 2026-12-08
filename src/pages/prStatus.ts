import type { PrStatus } from "../api/pr";

export const PR_STATUS_LABEL: Record<PrStatus, string> = {
  submitted: "Diajukan",
  checking: "Dicek procurement",
  revision: "Perlu revisi",
  to_finance: "Diajukan ke finance",
  awaiting_director: "Menunggu ACC direktur",
  approved: "Di-ACC direktur",
  purchased: "Sudah dibeli",
  received: "Barang diterima",
  cancelled: "Dibatalkan",
};

// Urutan tahap pada tracker (Perlu revisi dan Dibatalkan ditampilkan terpisah)
export const PR_FLOW: PrStatus[] = [
  "submitted",
  "checking",
  "to_finance",
  "awaiting_director",
  "approved",
  "purchased",
  "received",
];

export const prStatusLabel = (s: string): string =>
  PR_STATUS_LABEL[s as PrStatus] ?? s;

export const prBadgeClass = (s: string): string =>
  "pr-badge" +
  (s === "revision" ? " warn" : s === "cancelled" ? " muted" : s === "received" ? " done" : "");

export const rupiah = (n: number): string =>
  "Rp " + Math.round(n).toLocaleString("id-ID");

export const fmtDate = (s: string | null): string => {
  if (!s) return "-";
  const d = new Date(s);
  return isNaN(d.getTime())
    ? s
    : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
};

export const fmtDateTime = (s: string): string => {
  const d = new Date(s);
  return isNaN(d.getTime())
    ? s
    : d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};
