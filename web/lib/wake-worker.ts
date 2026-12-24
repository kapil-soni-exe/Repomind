export async function wakeWorker(): Promise<void> {
  const url = process.env.WORKER_URL;
  if (!url) {
    console.warn("WORKER_URL is not set, cannot wake the worker");
    return;
  }

  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    console.log("wake worker:", res.status);
  } catch (error) {
    // A timeout is normal on a cold start: the request still reaches the host.
    console.warn("wake worker failed:", error instanceof Error ? error.name : "unknown");
  }
}