---
"azdo-npm-auth": patch
---

On macOS and Linux, make the user `.npmrc` readable and writable by you alone. The file holds your Azure DevOps token, but it was created with the default permissions, so on most machines every other account could read it (mode `644`). It is now created with mode `600`, and an existing user `.npmrc` with wider permissions is restricted to `600` before the token is written to it, which is also what npm does when it writes that file. Running `azdo-npm-auth` again is enough to fix a file left by an earlier version. If the permissions cannot be changed, `azdo-npm-auth` says so and still writes the file, as it did before. Nothing changes on Windows, where access to the file is not governed by these permissions.
