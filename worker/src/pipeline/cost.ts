const MODEL_PRICING: Record<
  string,
  { inputPerMillionUsd: number; outputPerMillionUsd: number }
> = {
  "gemini-3.5-flash-lite": {
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
  },
};

// Returns null for an unknown model: better no number than an invented one.
export function calculateCostUsd(
  model: string,
  tokensIn: number,
  tokensOut: number,
): number | null {
  const price = MODEL_PRICING[model];
  if (!price) return null;

  return (
    (tokensIn / 1_000_000) * price.inputPerMillionUsd +
    (tokensOut / 1_000_000) * price.outputPerMillionUsd
  );
}