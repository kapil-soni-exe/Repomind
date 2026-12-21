import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { reviewDiff } from "../src/pipeline/call-llm";

type Expected = { file: string; lines: number[]; category: string };
type Case = { id: string; diff: string; expected: Expected[] };

const DIR = join(process.cwd(), "eval/cases");

async function main() {
  let expected = 0, found = 0, extra = 0, errors = 0;

  for (const name of readdirSync(DIR).filter((f) => f.endsWith(".json")).sort()) {
    const c: Case = JSON.parse(readFileSync(join(DIR, name), "utf8"));
    try {
      const { review } = await reviewDiff(c.diff);
      const left = [...review.issues];
      let hits = 0;

      for (const e of c.expected) {
        const i = left.findIndex((x) => x.file === e.file && e.lines.includes(x.line));
        if (i >= 0) {
          hits++;
          left.splice(i, 1); // ek issue sirf ek baar match ho
        }
      }

      expected += c.expected.length;
      found += hits;
      extra += left.length;
      console.log(`${c.id}: ${hits}/${c.expected.length} found, ${left.length} extra`);
      if (left.length) console.log(left);
    } catch (err) {
      errors++;
      console.error(`${c.id}: ERROR`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`\nDetected ${found}/${expected} | extra: ${extra} | errored cases: ${errors}`);
}

main();