export function parseLimit(
  raw: string | null,
  defaultLimit: number,
  maxLimit: number,
): number | null {
  if (raw === null) return defaultLimit;
  if (!/^\d+$/.test(raw)) return null; // abc, -5, 2.5, "" sab reject
  const n = Number(raw);
  if (n < 1) return null; // 0 reject
  return Math.min(n, maxLimit); // bada number clamp
}

export function parseSince(raw: string | null): Date | null | undefined {
  if (raw === null) return undefined; // param diya hi nahi
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d; // null = invalid
}

const INT32_MAX = 2_147_483_647;

export function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null; // abc, -3, 1.5, khali sab reject
  const n = Number(raw);
  if (n < 1 || n > INT32_MAX) return null;
  return n;
}