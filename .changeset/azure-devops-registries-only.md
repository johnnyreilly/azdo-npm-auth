---
"azdo-npm-auth": patch
---

Only write the Azure DevOps token against Azure DevOps feeds. Previously every `https` registry in the project `.npmrc` (or passed with `--registry`) got credentials in the user `.npmrc`, so npm would send your Azure DevOps token to registries such as Artifactory or a private proxy. Now only registries at `pkgs.dev.azure.com` or `ORGANIZATION.pkgs.visualstudio.com` are used: other registries in a project `.npmrc` are skipped with a message, and `--registry` with any other URL is an error. Feeds on any other host are no longer accepted, and that includes a feed on an on-premises Azure DevOps Server used with `--pat`.

If you have run an earlier version against a project `.npmrc` that lists other registries, remove the entries for those registries from the `; begin auth token` section of your user `.npmrc`, and revoke the token that was written there.
