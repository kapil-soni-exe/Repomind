import { generateText, Output } from "ai";
import { google } from "@ai-sdk/google";
import { ReviewResultSchema } from "@repomind/shared";

const SYSTEM = `You are a careful senior code reviewer.
Review ONLY the lines added in the diff (lines starting with "+").
"line" must be the line number in the NEW version of the file.
Look specifically for: SQL or command injection, hardcoded credentials or secrets,
authentication or authorization bypass, unsafe handling of user input,
missing error handling, resource leaks, and obvious logic errors.
Report each distinct problem as its own issue.
Report real problems only. Do not invent issues.
If there is nothing wrong, return an empty issues array.`;

export async function reviewDiff(diff: string) {
  const modelName = process.env.GEMINI_MODEL;
  if (!modelName) throw new Error("GEMINI_MODEL is not set");

  const start = Date.now();
  const result = await generateText({
    model: google(modelName),
    output: Output.object({ schema: ReviewResultSchema }),
    system: SYSTEM,
    prompt: `Review this diff:\n\n${diff}`,
    temperature: 0,
  });

  return {
    review: result.output,
    model: modelName,
    tokensIn: result.usage.inputTokens ?? 0,
    tokensOut: result.usage.outputTokens ?? 0,
    latencyMs: Date.now() - start,
  };
}