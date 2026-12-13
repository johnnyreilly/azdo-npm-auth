import type { Logger } from "./shared/cli/logger.js";
import type { ParsedProjectNpmrc } from "./types.js";

/** The host of Azure DevOps feeds, eg `https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/` */
const azureDevOpsHost = "pkgs.dev.azure.com";

/** The older host of Azure DevOps feeds, eg `https://johnnyreilly.pkgs.visualstudio.com/_packaging/feed/npm/registry/` */
const azureDevOpsLegacyHost = /^[^.]+\.pkgs\.visualstudio\.com$/;

/**
 * A description of where a registry lives which is safe to log:
 * the host alone, without any path, query or credentials from the URL
 */
export function describeRegistryHost(registry: string): string {
	return parseUrl(registry)?.host ?? "an unreadable URL";
}

/**
 * Is the registry an Azure DevOps feed?
 *
 * The token this tool writes is an Azure DevOps one, and npm sends it to
 * whichever registry it is written against. So this compares the parsed
 * host exactly, rather than looking for a host name somewhere in the string
 */
export function isAzureDevOpsRegistry(registry: string): boolean {
	const url = parseUrl(registry);

	if (url?.protocol !== "https:" || url.username || url.password) {
		return false;
	}

	return (
		url.hostname === azureDevOpsHost || azureDevOpsLegacyHost.test(url.hostname)
	);
}

export function makeParsedProjectNpmrcFromRegistry({
	registry,
	scope,
	logger,
	fullRegistryMatch,
}: {
	/** eg `https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/` */
	registry: string;
	/** eg `@myorg` */
	scope?: string;
	/** eg `@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/` */
	fullRegistryMatch?: string;
	logger: Logger;
}): ParsedProjectNpmrc {
	if (!registry.startsWith("https:")) {
		throw new Error("Unable to extract information");
	}
	if (!isAzureDevOpsRegistry(registry)) {
		throw new Error(
			`The registry at ${describeRegistryHost(registry)} is not an Azure DevOps feed; expected a URL at ${azureDevOpsHost} or ORGANIZATION.pkgs.visualstudio.com`,
		);
	}
	const urlWithoutRegistryAtStart = registry.replace("https:", "");
	const urlWithoutRegistryAtEnd = urlWithoutRegistryAtStart.replace(
		/registry\/$/,
		"",
	);
	// extract the organization which we will use as the username
	// not sure why this is the case, but this is the behaviour
	// defined in ADO
	const organization = urlWithoutRegistryAtEnd.split("/")[3];

	logger.info(`Parsed:
- fullRegistryMatch: ${fullRegistryMatch ?? ""}
- scope: ${scope ?? ""}
- organization: ${organization}
- urlWithoutRegistryAtStart: ${urlWithoutRegistryAtStart}
- urlWithoutRegistryAtEnd: ${urlWithoutRegistryAtEnd}`);

	return {
		fullRegistryMatch,
		urlWithoutRegistryAtStart,
		urlWithoutRegistryAtEnd,
		organization,
		scope,
	};
}

function parseUrl(value: string): undefined | URL {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}
