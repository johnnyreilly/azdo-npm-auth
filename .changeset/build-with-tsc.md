---
"azdo-npm-auth": patch
---

Build the package with the TypeScript compiler (`tsc`) instead of tsup.

Nothing changes in how the tool or the library behaves. The published JavaScript is laid out differently (it keeps its comments, for example), and one internal file that nothing used is no longer published.
