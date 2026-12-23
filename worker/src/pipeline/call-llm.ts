import { generateText, Output, NoObjectGeneratedError } from "ai";
import { google } from "@ai-sdk/google";
import { ReviewResultSchema } from "@repomind/shared";
import { numberDiffLines } from "./number-diff";

const SYSTEM = `You are a careful senior code reviewer.
Every diff line starts with a tag. [L12] means that line is number 12 in the NEW version of the file. [--] means a removed line, which has no new-file number.
Review ONLY added lines (a tag followed by "+").
"line" must be exactly the number inside the [L..] tag of the added line where the problem is. Never guess or calculate a line number.
Look specifically for: SQL or command injection, hardcoded credentials or secrets,
authentication or authorization bypass, unsafe handling of user input,
missing error handling, resource leaks, and obvious logic errors,
values that can be null or undefined (check the related files for return types and comments) and are used without a check,
async calls whose Promise is not awaited or handled,
sensitive data (passwords, tokens, personal data) written to logs,
errors that are caught and silently ignored, so that a failure looks like success.
Report each distinct problem as its own issue.
Report real problems only. Explain only what the code actually does. Before stating a consequence
(which exception is thrown, what value is returned), be sure it is what the language really does.
If you are not sure of the exact behavior, describe the risk in general terms instead of guessing.
Do not invent issues.
If there is nothing wrong, return an empty issues array.

When you can fix an issue safely by replacing consecutive added lines in the same file, set "fix".
"startLine" and "endLine" are [L..] numbers (inclusive). "replacement" is the exact new code for those lines,
with the original indentation, without [L..] tags or "+" signs.
Keep the fix small and never include unrelated lines, but a complete multi-line fix is better than none.
For a resource that is not released on every path, replace all lines from the line after it is acquired
through its release with a try/finally block.
For a hardcoded secret, replace the literal with process.env.<DESCRIPTIVE_NAME> (for example process.env.API_KEY) and keep the rest of the code working.
If the fix needs several lines, include all of them in the replacement.
Omit "fix" only when the right change depends on code you cannot see or on a design decision.`;

export async function reviewDiff(
  diff: string,
  options?: { abortSignal?: AbortSignal; context?: string },
) {
  const modelName = process.env.GEMINI_MODEL;
  if (!modelName) throw new Error("GEMINI_MODEL is not set");

  options?.abortSignal?.throwIfAborted();

  const related = options?.context
    ? `Related files (for reference; report issues only on added lines in the diff):\n${options.context}\n\n`
    : "";

  const basePrompt = `${related}Review this diff:\n\n${numberDiffLines(diff)}`;
  const start = Date.now();

  const run = (prompt: string) =>
    generateText({
      model: google(modelName),
      output: Output.object({ schema: ReviewResultSchema }),
      system: SYSTEM,
      prompt,
      temperature: 0,
      abortSignal: options?.abortSignal,
    });

  let result;
  try {
    result = await run(basePrompt);
  } catch (err) {
    options?.abortSignal?.throwIfAborted();
    if (!NoObjectGeneratedError.isInstance(err)) throw err;

    const reason = String(err.cause ?? err.message).slice(0, 500);
    console.warn("LLM output failed validation, retrying once:", reason);

    result = await run(
      `${basePrompt}\n\nYour previous answer was rejected because: ${reason}\nReturn valid output that matches the required schema exactly.`,
    );
  }

  return {
    review: result.output,
    rawOutput: result.text,
    model: modelName,
    tokensIn: result.usage.inputTokens ?? 0,
    tokensOut: result.usage.outputTokens ?? 0,
    latencyMs: Date.now() - start,
  };
}
