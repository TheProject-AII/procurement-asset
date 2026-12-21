import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export type AuctionStatus = "draft" | "active" | "closed" | "sold" | "cancelled";

export interface AuctionRow {
  id: number;
  asset_code: string;
  asset_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  source: "asset" | "vehicle";
  entity_code: string;
  entity_name: string;
  title: string;
  description: string | null;
  start_price: number;
  bid_step: number;
  starts_at: string;
  ends_at: string;
  extend_minutes: number;
  pickup_location: string | null;
  pic_name: string;
  pic_title: string;
  status: AuctionStatus;
  top_bid: number | null;
  bid_count: number;
}

export interface AuctionBid {
  id: number;
  bidder_name: string;
  bidder_phone: string;
  bidder_email: string;
  bidder_type: "personal" | "company";
  company_name: string | null;
  npwp: string | null;
  company_address: string | null;
  pic_title: string | null;
  amount: number;
  created_ms: number;
}

export interface AuctionDetail extends AuctionRow {
  bids: AuctionBid[];
}

export interface AuctionCandidate {
  asset_code: string;
  asset_name: string;
  category: string;
  location: string | null;
}

export interface AuctionInput {
  source?: "asset" | "vehicle";
  asset_code: string;
  title: string;
  description: string | null;
  start_price: number;
  bid_step: number;
  starts_at: string;
  ends_at: string;
  extend_minutes: number;
  pickup_location: string | null;
  pic_name: string;
  pic_title: string;
}

export const listAuctions = (status?: string) =>
  apiGet<AuctionRow[]>(
    "/api/auctions" + (status ? "?status=" + encodeURIComponent(status) : ""),
  );

export const getAuctionCandidates = () =>
  apiGet<AuctionCandidate[]>("/api/auctions/candidates");

export const getVehicleAuctionCandidates = () =>
  apiGet<AuctionCandidate[]>("/api/auctions/candidates/vehicles");

export const getAuction = (id: number) =>
  apiGet<AuctionDetail>("/api/auctions/" + id);

export const createAuction = (input: AuctionInput) =>
  apiPost<{ id: number }>("/api/auctions", input);

export const updateAuction = (id: number, input: Partial<AuctionInput>) =>
  apiPatch<{ ok: boolean }>("/api/auctions/" + id, input);

export const publishAuction = (id: number) =>
  apiPost<{ ok: boolean }>("/api/auctions/" + id + "/publish");

export const cancelAuction = (id: number) =>
  apiPost<{ ok: boolean }>("/api/auctions/" + id + "/cancel");

export const deleteAuction = (id: number) =>
  apiDelete<{ ok: boolean }>("/api/auctions/" + id);

export const markAuctionSold = (id: number) =>
  apiPost<{ ok: boolean }>("/api/auctions/" + id + "/sold");