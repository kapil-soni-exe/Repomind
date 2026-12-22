import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { reviewDiff } from "../src/pipeline/call-llm";
import { buildContext } from "../src/pipeline/build-context";
import { parseAddedLines, validateFix } from "../src/pipeline/validate-fix";

type ExpectedFix = { mustMatch?: string; mustNotMatch?: string };
type Expected = {
  file: string;
  lines: number[];
  category: string;
  fix?: ExpectedFix;
};
type Case = {
  id: string;
  files: Record<string, string>;
  diff: string;
  expected: Expected[];
};

const DIR = join(process.cwd(), "eval/cases");

// A fix passes if it survives validateFix and matches the pattern rules of the case.
function fixPasses(replacement: string, rule: ExpectedFix) {
  if (rule.mustMatch && !new RegExp(rule.mustMatch).test(replacement))
    return false;
  if (rule.mustNotMatch && new RegExp(rule.mustNotMatch).test(replacement))
    return false;
  return true;
}

async function main() {
  let expected = 0,
    found = 0,
    extra = 0,
    errors = 0;
  let fixChecks = 0,
    fixOk = 0;

  for (const name of readdirSync(DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()) {
    const c: Case = JSON.parse(readFileSync(join(DIR, name), "utf8"));
    try {
      const context = await buildContext(
        c.diff,
        async (p) => c.files[p] ?? null,
      );
      console.log(`  ${c.id}: context ${context.length} chars`);
      const { review } = await reviewDiff(c.diff, { context });
      const added = parseAddedLines(c.diff);
      const left = [...review.issues];
      let hits = 0;

      for (const e of c.expected) {
        const i = left.findIndex(
          (x) => x.file === e.file && e.lines.includes(x.line),
        );
        if (i < 0) {
          console.log(
            `  ${c.id}: MISSED ${e.file}:${e.lines[1]} (${e.category})`,
          );

          continue;
        }

        const issue = left[i];
        hits++;
        left.splice(i, 1); // one issue can match only one expectation

        if (e.fix) {
          fixChecks++;
          const checked = validateFix(issue, added);
          if (checked && fixPasses(checked.replacement, e.fix)) {
            fixOk++;
          } else {
            console.log(`  ${c.id}: fix FAILED`, {
              raw: issue.fix ?? "model gave no fix",
              validated: checked ?? "dropped",
            });
          }
        }
      }

      expected += c.expected.length;
      found += hits;
      extra += left.length;
      console.log(
        `  ${c.id}: reviewer reported`,
        review.issues.map((x) => `${x.file}:${x.line} ${x.title}`),
      );
      console.log(
        `${c.id}: ${hits}/${c.expected.length} found, ${left.length} extra`,
      );
      if (left.length) console.log(left);
    } catch (err) {
      errors++;
      console.error(`${c.id}: ERROR`, err instanceof Error ? err.message : err);
    }
  }

  console.log(
    `\nDetected ${found}/${expected} | fixes ok ${fixOk}/${fixChecks} | extra: ${extra} | errored cases: ${errors}`,
  );
}

main();
