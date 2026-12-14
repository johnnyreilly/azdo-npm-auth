#!/usr/bin/env bash
#
# A smoke test to run by hand: does the token that azdo-npm-auth wrote to your
# user .npmrc really let pnpm install from an Azure DevOps feed?
#
# Usage:
#
#   scripts/smoke-test.sh [PROJECT_DIRECTORY]
#
# PROJECT_DIRECTORY (by default, the current directory) is a project which
# installs from an Azure DevOps feed: it holds a package.json, and an .npmrc
# that names the feed. Run azdo-npm-auth there first, for example the latest
# published version:
#
#   npx --yes azdo-npm-auth@latest
#
# This then runs `pnpm install` in that project with nothing to help it but a
# copy of your user .npmrc: an otherwise empty home directory, an empty
# environment, an empty store and an empty cache. So every package has to be
# downloaded from the feed, using the token. If the install succeeds, the token
# works.
#
# It creates no token and does not change your user .npmrc. It does reinstall
# the project's node_modules, from a store which is removed when the script
# ends: so the next time you run `pnpm install` in the project, pnpm removes
# node_modules and installs again (on a terminal, pnpm 11 asks before it does).
# For macOS and Linux.

set -euo pipefail

project_directory="${1:-.}"
user_npmrc="$HOME/.npmrc"

if [ ! -f "$project_directory/package.json" ] || [ ! -f "$project_directory/.npmrc" ]; then
	echo "No package.json and .npmrc found in $project_directory: give the directory of a project which installs from an Azure DevOps feed" >&2
	exit 2
fi

if [ ! -f "$user_npmrc" ]; then
	echo "No $user_npmrc found: run azdo-npm-auth in $project_directory first" >&2
	exit 2
fi

# only you can read a directory made by mktemp, which matters as the copy of
# your user .npmrc holds your token
work_directory="$(mktemp -d)"
trap 'rm -rf "$work_directory"' EXIT

mkdir "$work_directory/home"
cp "$user_npmrc" "$work_directory/home/.npmrc"
chmod 600 "$work_directory/home/.npmrc"

cd "$project_directory"

# COREPACK_HOME is given, as if pnpm is run through Corepack then that is where
# it is installed, and it would otherwise be looked for (and not found, so
# downloaded again) in the empty home directory
if env -i \
	PATH="$PATH" \
	HOME="$work_directory/home" \
	COREPACK_HOME="${COREPACK_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/node/corepack}" \
	NUGET_CREDENTIALPROVIDER_SESSIONTOKENCACHE_ENABLED="false" \
	pnpm install \
	--force \
	--store-dir "$work_directory/pnpm-store" \
	--cache-dir "$work_directory/pnpm-cache" \
	--ignore-scripts \
	--loglevel debug; then
	echo
	echo "Smoke test passed: pnpm installed from the feed using only your user .npmrc"
else
	echo >&2
	echo "Smoke test FAILED: pnpm could not install using only your user .npmrc (see above)" >&2
	exit 1
fi
