import { posix } from "node:path";

export function resolveImport(fromFile: string, importPath: string) {
  const base = posix.join(posix.dirname(fromFile), importPath);
  if (/\.tsx?$/.test(base)) return [base];

  // ESM projects mein './users.js' likhte hain jabki file users.ts hoti hai
  const stem = base.replace(/\.jsx?$/, "");
  const exts = ["ts", "tsx", "js", "jsx"];
  return [
    ...exts.map((e) => `${stem}.${e}`),
    ...exts.map((e) => `${stem}/index.${e}`),
  ];
}