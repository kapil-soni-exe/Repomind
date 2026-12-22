import ts from "typescript";

export function extractRelativeImports(source: string) {
  return ts
    .preProcessFile(source, true, true)
    .importedFiles.map((f) => f.fileName)
    .filter((p) => p.startsWith("."));
}