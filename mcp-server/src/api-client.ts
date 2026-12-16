const RAW_URL = process.env.REPOMIND_API_URL || "http://localhost:3000";
const BASE_URL = RAW_URL.replace(/\/+$/, "");
const API_KEY = process.env.REPOMIND_API_KEY;

if (!API_KEY) {
  console.error("FATAL: REPOMIND_API_KEY environment variable is required");
  process.exit(1);
}

let hostname = "";
try {
  hostname = new URL(BASE_URL).hostname;
} catch {
  console.error(`FATAL: REPOMIND_API_URL is not a valid URL: ${RAW_URL}`);
  process.exit(1);
}

const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
if (BASE_URL.startsWith("http://") && !isLocal) {
  console.error(
    "WARNING: REPOMIND_API_URL is not https, the API key would travel unencrypted",
  );
}

export async function apiGet<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not reach ${BASE_URL} (${reason})`);
  }

  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`HTTP ${res.status}: ${text}`);
  }

  return res.json() as Promise<T>;
}