/** Helpers shared by forms. */

/** Convert empty strings to null (the API expects null for empty optional fields). */
export function nullify<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = typeof v === "string" && v.trim() === "" ? null : v;
  return out as T;
}

export const asNumber = (v: unknown) => (v === "" || v === null || v === undefined ? Number.NaN : Number(v));
export const asOptionalNumber = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
export const asOptionalString = (v: unknown) => (v === "" || v === undefined ? null : v);
