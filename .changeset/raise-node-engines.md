---
"azdo-npm-auth": patch
---

Raise the declared minimum Node.js version from 18.3.0 to 20.12.0.

The tool already failed to start on anything older (`SyntaxError: The requested module 'node:util' does not provide an export named 'styleText'`), because its dependencies need Node.js 20.12 or later. The `engines` field in `package.json` now says so, which lets package managers warn at install time instead of the tool crashing when it runs.
