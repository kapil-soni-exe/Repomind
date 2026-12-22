import { extractRelativeImports } from "./extract-imports";
import { resolveImport } from "./resolve-import";

export type ReadFile = (path: string) => Promise<string | null>;

const MAX_CHARS = 20_000;

export async function buildContext(diff: string, readFile: ReadFile) {
  const changed = [...diff.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1].trim());
  const seen = new Set<string>(changed);
  let context = "";

  for (const file of changed) {
    const source = await readFile(file);
    if (!source) continue;

    for (const imp of extractRelativeImports(source)) {
      for (const path of resolveImport(file, imp)) {
        if (seen.has(path)) break;
        const content = await readFile(path);
        if (content === null) continue;

        seen.add(path);
        const block = `\n--- ${path} ---\n${content}`;
        if (context.length + block.length <= MAX_CHARS) context += block;
        break;
      }
    }
  }
  return context;
}