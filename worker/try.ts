import { numberDiffLines } from "./src/pipeline/number-diff";

const diff = `diff --git a/abc.ts b/abc.ts
--- a/abc.ts
+++ b/abc.ts
@@ -1,3 +1,4 @@
 import x from "x";
-old line
+const API_KEY = "sk-live-12345";
+const y = 1;
 function f() {}
`;

console.log(numberDiffLines(diff));