import { apiGet } from "./client";

export interface PublicVehicle {
  plate_number: string;
  model: string | null;
  model_year: number | null;
  color: string | null;
  owner: string | null;
}

export const getPublicVehicle = (plate: string) =>
  apiGet<PublicVehicle>("/api/public/vehicles/" + encodeURIComponent(plate));
