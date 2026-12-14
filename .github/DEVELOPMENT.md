# Development

After [forking the repo from GitHub](https://help.github.com/articles/fork-a-repo) and [installing pnpm](https://pnpm.io/installation):

```shell
git clone https://github.com/johnnyreilly/azdo-npm-auth
cd azdo-npm-auth
pnpm install
```

> This repository includes a list of suggested VS Code extensions.
> It's a good idea to use [VS Code](https://code.visualstudio.com) and accept its suggestion to install them, as they'll help with development.

## Building

Run the [TypeScript](https://www.typescriptlang.org) compiler locally to build source files from `src/` into output files in `lib/`:

```shell
pnpm build
```

The build empties `lib/` first, then compiles with `tsconfig.build.json`, which leaves the tests out.

Add `--watch` to run the compiler in a watch mode that recompiles into `lib/` as you save files:

```shell
pnpm build --watch
```

## Test local build

To try out the local build with a specific package, you can use the `--config` flag to specify the path to the package's `.npmrc` file:

```bash
pnpm start --config PATH_TO_PACKAGE/.npmrc
```

## Formatting

[Prettier](https://prettier.io) is used to format code.
It should be applied automatically when you save files in VS Code or make a Git commit.

To manually reformat all files, you can run:

```shell
pnpm format --write
```

## Linting

[ESLint](https://eslint.org) is used with with [typescript-eslint](https://typescript-eslint.io)) to lint JavaScript and TypeScript source files.
You can run it locally on the command-line:

```shell
pnpm run lint
```

ESLint can be run with `--fix` to auto-fix some lint rule complaints:

```shell
pnpm run lint --fix
```

Note that you'll likely need to run `pnpm build` before `pnpm lint` so that lint rules which check the file system can pick up on any built files.

## Testing

[Vitest](https://vitest.dev) is used for tests.
You can run it locally on the command-line:

```shell
pnpm run test
```

Add the `--coverage` flag to compute test coverage and place reports in the `coverage/` directory:

```shell
pnpm run test --coverage
```

Note that [console-fail-test](https://github.com/JoshuaKGoldberg/console-fail-test) is enabled for all test runs.
Calls to `console.log`, `console.warn`, and other console methods will cause a test to fail.

### Tests that run npm and pnpm

`src/npmClientAuthentication.test.ts` runs a real `npm install` and a real `pnpm install`, so both need to be on your `PATH`.
It checks that those clients, given the user `.npmrc` this tool writes, send the token to the feed and can install from it.
The feed is a stand-in registry which the test serves from `127.0.0.1`, and the home directory is a temporary one, so nothing leaves your machine, and your own `.npmrc` is neither read nor changed.
These tests are skipped on Windows.

### Debugging Tests

This repository includes a [VS Code launch configuration](https://code.visualstudio.com/docs/editor/debugging) for debugging unit tests.
To launch it, open a test file, then run _Debug Current Test File_ from the VS Code Debug panel (or press F5).

## Type Checking

You should be able to see suggestions from [TypeScript](https://typescriptlang.org) in your editor for all open files.

However, it can be useful to run the TypeScript command-line (`tsc`) to type check all files in `src/`:

```shell
pnpm tsc
```

Add `--watch` to keep the type checker running in a watch mode that updates the display as you save files:

```shell
pnpm tsc --watch
```

## Smoke Testing Against a Real Feed

The tests never talk to Azure DevOps, so they cannot tell you that a token made by `azdo-npm-auth` is accepted by a real feed.
`scripts/smoke-test.sh` checks that by hand, on macOS and Linux.
It is worth running after a release.

In a project which installs from an Azure DevOps feed, first run the version of `azdo-npm-auth` you want to check, for example the latest published one:

```shell
npx --yes azdo-npm-auth@latest
```

Then run the script, giving it that project's directory (or run it from that directory, with no argument):

```shell
PATH_TO_AZDO_NPM_AUTH/scripts/smoke-test.sh PATH_TO_PROJECT
```

It runs `pnpm install` in that project with only a copy of your user `.npmrc` to help it: an otherwise empty home directory, an empty environment, an empty store and an empty cache.
Every package then has to be downloaded from the feed using the token, so if the install succeeds, the token works.

The script creates no token and does not change your user `.npmrc`.
It does reinstall the project's `node_modules`, from a store which is removed when the script ends.
So the next time you run `pnpm install` in that project, pnpm will want to remove `node_modules` and install again: it asks first on a terminal, and without one it stops with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`.
The copy of your user `.npmrc` goes into a temporary directory that only you can read, which is removed when the script ends.
