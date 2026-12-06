const BASE_URL = process.env.REPOMIND_API_URL || "http://localhost:3000";
const API_KEY = process.env.REPOMIND_API_KEY;

if (!API_KEY) {
  console.error("FATAL: REPOMIND_API_KEY environment variable is required");
  process.exit(1);
}

if (BASE_URL.startsWith("http://") && !BASE_URL.includes("localhost")) {
  console.error(
    "WARNING: REPOMIND_API_URL is not https, the API key would travel unencrypted",
  );
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`HTTP ${res.status}: ${text}`);
  }

  return res.json() as Promise<T>;
}
