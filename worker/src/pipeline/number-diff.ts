export function numberDiffLines(diff: string): string {
  const out: string[] = [];
  let inHunk = false;
  let oldLeft = 0;
  let newLeft = 0;
  let newLine = 0;

  for (const line of diff.split("\n")) {
    if (inHunk) {
      if (line.startsWith("\\")) {
        out.push(line); // "\ No newline at end of file"
        continue;
      }

      const c = line[0];
      if (c === "+") {
        out.push(`[L${newLine}] ${line}`);
        newLine++;
        newLeft--;
      } else if (c === "-") {
        out.push(`[--] ${line}`);
        oldLeft--;
      } else {
        out.push(`[L${newLine}] ${line}`); // context line
        newLine++;
        oldLeft--;
        newLeft--;
      }

      if (oldLeft <= 0 && newLeft <= 0) inHunk = false;
      continue;
    }

    const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (m) {
      oldLeft = m[1] === undefined ? 1 : Number(m[1]);
      newLine = Number(m[2]);
      newLeft = m[3] === undefined ? 1 : Number(m[3]);
      inHunk = true;
    }
    out.push(line); 
  }

  return out.join("\n");
}