export async function wakeWorker(): Promise<void> {
  const url = process.env.WORKER_URL;
  if (!url) return;

  try {
    await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  } catch {
    
  }
}