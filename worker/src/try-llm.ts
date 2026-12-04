import "dotenv/config";
import { generateText, Output } from "ai";
import { google } from "@ai-sdk/google";
import { ReviewResultSchema } from "@repomind/shared";

const fakeDiff = `diff --git a/src/auth.ts b/src/auth.ts
--- a/src/auth.ts
+++ b/src/auth.ts
@@ -1,2 +1,5 @@
 export function login(user: string, password: string) {
+  const query = "SELECT * FROM users WHERE name = '" + user + "'";
+  if (password === "admin123") return true;
+  return db.run(query);
 }`;

const system = `You are a careful senior code reviewer.
Review ONLY the lines added in the diff (lines starting with "+").
"line" must be the line number in the NEW version of the file.
Look specifically for: SQL or command injection, hardcoded credentials or secrets,
authentication or authorization bypass, unsafe handling of user input,
missing error handling, resource leaks, and obvious logic errors.
Report each distinct problem as its own issue.
Report real problems only. Do not invent issues.
If there is nothing wrong, return an empty issues array.`;

async function main() {
  const result = await generateText({
    model: google("gemini-3.5-flash-lite"),
    output: Output.object({ schema: ReviewResultSchema }),
    system,
    prompt: `Review this diff:\n\n${fakeDiff}`,
    temperature: 0,
  });

  console.log(JSON.stringify(result.output, null, 2));
  console.log("usage:", result.usage);
}

main();