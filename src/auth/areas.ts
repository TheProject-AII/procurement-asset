export type Area = "office" | "workshop";

const AREA_KEY = "prime_area";

export function areasOf(role: string | undefined): Area[] {
  if (role === "admin" || role === "manager") return ["office", "workshop"];
  if (role === "mekanik") return ["workshop"];
  return ["office"];
}

export function getArea(): Area | null {
  try {
    const v = sessionStorage.getItem(AREA_KEY);
    return v === "office" || v === "workshop" ? v : null;
  } catch {
    return null;
  }
}

export function setArea(a: Area): void {
  try {
    sessionStorage.setItem(AREA_KEY, a);
  } catch {
    /* abaikan */
  }
}

export function clearArea(): void {
  try {
    sessionStorage.removeItem(AREA_KEY);
  } catch {
    /* abaikan */
  }
}