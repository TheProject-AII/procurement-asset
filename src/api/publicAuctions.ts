import { apiGet, apiPost } from "./client";

export interface PublicAuction {
  id: number;
  title: string;
  description: string | null;
  category: string;
  brand: string | null;
  model: string | null;
  asset_condition: string;
  source: "asset" | "vehicle";
  plate_masked: string | null;
  vehicle_year: number | null;
  vehicle_color: string | null;
  start_price: number;
  bid_step: number;
  top_bid: number | null;
  bid_count: number;
  min_next_bid: number;
  starts_at: string;
  ends_at: string;
  pickup_location: string | null;
  phase: string;
  server_time: string;
  cover_slot: string | null;
}

export interface PublicBid {
  id: number;
  name: string;
  amount: number;
  created_ms: number;
}

export interface PublicAuctionDetail extends PublicAuction {
  photos: string[];
  bids: PublicBid[];
}

export const getPublicAuctions = () =>
  apiGet<{ server_time: string; items: PublicAuction[] }>(
    "/api/public/auctions",
  );

export const getPublicAuction = (id: string) =>
  apiGet<PublicAuctionDetail>("/api/public/auctions/" + encodeURIComponent(id));

export const publicPhotoUrl = (id: number, slot: string) =>
  (import.meta.env.VITE_API_URL ?? "") +
  "/api/public/auctions/" +
  id +
  "/photos/" +
  slot;

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function fmtLeft(ms: number): string {
  if (ms <= 0) return "0 detik";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return d + " hari " + h + " jam " + m + " menit " + sec + " detik";
  if (h > 0) return h + " jam " + m + " menit " + sec + " detik";
  return m + " menit " + sec + " detik";
}

export const PHASE_LABEL: Record<string, string> = {
  upcoming: "Segera dimulai",
  running: "Berlangsung",
  ended: "Berakhir",
  sold: "Terjual",
};

export const PHASE_CLASS: Record<string, string> = {
  upcoming: "draft",
  running: "active",
  ended: "closed",
  sold: "sold",
};

export const CONDITION_LABEL: Record<string, string> = {
  Excellent: "Sangat baik",
  Good: "Baik",
  Fair: "Cukup",
  Damaged: "Rusak",
};

export interface BidInput {
  name: string;
  phone: string;
  email: string;
  amount: number;
  single_name?: boolean;
  type?: "personal" | "company";
  company_name?: string;
  npwp?: string;
  company_address?: string;
  pic_title?: string;
}

export const placeBid = (id: number, b: BidInput) =>
  apiPost<{
    ok: boolean;
    id: number;
    amount: number;
    ends_at: string;
    extended: boolean;
  }>("/api/public/auctions/" + id + "/bids", b);