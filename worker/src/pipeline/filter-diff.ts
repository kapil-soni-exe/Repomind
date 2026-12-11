const SKIP_PATTERNS: RegExp[] = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)yarn\.lock$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)bun\.lockb?$/,
  /(^|\/)Cargo\.lock$/,
  /(^|\/)poetry\.lock$/,
  /(^|\/)Gemfile\.lock$/,
  /(^|\/)composer\.lock$/,
  /\.min\.(js|css)$/,
  /\.map$/,
  /(^|\/)(dist|build|\.next|node_modules|vendor)\//,
  /\.(png|jpe?g|gif|webp|ico|pdf|zip|woff2?|ttf|eot|mp4|mp3)$/i,
];

export function filterDiff(rawDiff: string): {
  diff: string;
  skippedFiles: string[];
} {
  const chunks = rawDiff.split(/^(?=diff --git )/m);
  const kept: string[] = [];
  const skippedFiles: string[] = [];

  for (const chunk of chunks) {
    const header = /^diff --git a\/(.+?) b\/(.+)$/m.exec(chunk);

    // text before the first "diff --git" (shouldn't happen) is kept as is
    if (!header) {
      kept.push(chunk);
      continue;
    }

    const path = header[2];
    const isBinary =
      /^Binary files .* differ$/m.test(chunk) ||
      chunk.includes("GIT binary patch");

    if (isBinary || SKIP_PATTERNS.some((re) => re.test(path))) {
      skippedFiles.push(path);
    } else {
      kept.push(chunk);
    }
  }

  return { diff: kept.join(""), skippedFiles };
}