import { apiPost } from "./client";

export const recordOpname = (code: string, changed: string[]) =>
  apiPost<{ ok: boolean }>(
    "/api/assets/" + encodeURIComponent(code) + "/opname",
    { changed },
  );