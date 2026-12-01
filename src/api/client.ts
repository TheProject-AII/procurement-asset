const BASE_URL = import.meta.env.VITE_API_URL ?? "";

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`Permintaan gagal (${res.status})`);
  return res.json() as Promise<T>;
}
