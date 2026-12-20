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
  if (raw === null) return undefined; // param not provided

  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null; // invalid

  // JS silently rolls impossible dates over (2026-02-31 -> 2026-03-03).
  // For date-only input, make sure the parsed date matches what was written.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (match) {
    const [, year, month, day] = match;
    const roundTrips =
      d.getUTCFullYear() === Number(year) &&
      d.getUTCMonth() + 1 === Number(month) &&
      d.getUTCDate() === Number(day);
    if (!roundTrips) return null;
  }

  return d;
}

const INT32_MAX = 2_147_483_647;

export function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null; // abc, -3, 1.5, khali sab reject
  const n = Number(raw);
  if (n < 1 || n > INT32_MAX) return null;
  return n;
}