import type { ParsedProjectNpmrc } from "./types.js";

import {
	describeRefusedRegistry,
	isAzureDevOpsRegistry,
	makeParsedProjectNpmrcFromRegistry,
} from "./projectNpmrcShared.js";
import { fallbackLogger, type Logger } from "./shared/cli/logger.js";
import { readFileSafe } from "./shared/readFileSafe.js";

export interface MatchedRegistry {
	fullRegistryMatch: string;
	registry: string;
	scope: string | undefined;
}

export function parseNpmrcContent(npmrcContents: string): MatchedRegistry[] {
	const regex = /^(?<scope>@[\w-]+:)?registry=(?<registry>.*)$/gm;

	const matches: MatchedRegistry[] = [];
	let match: null | RegExpExecArray;
	while ((match = regex.exec(npmrcContents)) !== null) {
		if (!match.groups?.registry) {
			throw new Error(`Unable to extract registry from project .npmrc`);
		}

		const registry = match.groups.registry.trim();

		const scope = match.groups.scope;

		matches.push({
			fullRegistryMatch: match[0],
			registry,
			scope: scope ? scope.substring(0, scope.length - 1) : undefined,
		});
	}

	if (matches.length === 0) {
		throw new Error(`Unable to extract information from project .npmrc`);
	}

	return matches;
}

/**
 * Read the project .npmrc file to acquire necessary info
 */
export async function projectNpmrcParse({
	npmrcPath,
	logger = fallbackLogger,
}: {
	npmrcPath: string;
	logger?: Logger;
}): Promise<ParsedProjectNpmrc[]> {
	logger.info(`Loading .npmrc at: ${npmrcPath}`);

	const npmrcContents = await readFileSafe(npmrcPath, "");

	if (!npmrcContents) {
		throw new Error(`No .npmrc found at: ${npmrcPath}`);
	}

	// a project .npmrc can list registries which are nothing to do with Azure DevOps;
	// the token must never be written against those, so they are left out here
	const matches = parseNpmrcContent(npmrcContents).filter(
		({ registry, scope }) => {
			if (isAzureDevOpsRegistry(registry)) {
				return true;
			}

			logger.info(
				`Skipping the ${scope ? `${scope} ` : ""}registry at ${describeRefusedRegistry(registry)}: it is not an Azure DevOps Services feed (https://pkgs.dev.azure.com/… or https://ORGANIZATION.pkgs.visualstudio.com/…), so no token will be written for it`,
			);

			return false;
		},
	);

	if (matches.length === 0) {
		throw new Error(
			`No Azure DevOps Services registry found in project .npmrc`,
		);
	}

	return matches.map(({ registry, scope, fullRegistryMatch }) =>
		makeParsedProjectNpmrcFromRegistry({
			registry,
			scope,
			logger,
			fullRegistryMatch,
		}),
	);
}
