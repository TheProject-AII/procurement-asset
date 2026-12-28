import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export interface Technician {
  id: number;
  employee_id: number;
  is_active: boolean;
  nik: string | null;
  name: string;
  department: string | null;
  position: string | null;
}

export interface Candidate {
  id: number;
  nik: string;
  name: string;
  department: string | null;
  position: string | null;
}

export const listTechnicians = () =>
  apiGet<{ data: Technician[] }>("/api/fms/technicians");

export const searchTechnicianCandidates = (q: string) =>
  apiGet<{ data: Candidate[] }>(
    "/api/fms/technicians/candidates?q=" + encodeURIComponent(q),
  );

export const addTechnician = (employeeId: number) =>
  apiPost<{ id: number }>("/api/fms/technicians", { employee_id: employeeId });

export const setTechnicianActive = (id: number, isActive: boolean) =>
  apiPatch<{ ok: boolean }>("/api/fms/technicians/" + id, { is_active: isActive });

export const deleteTechnician = (id: number) =>
  apiDelete<{ ok: boolean }>("/api/fms/technicians/" + id);