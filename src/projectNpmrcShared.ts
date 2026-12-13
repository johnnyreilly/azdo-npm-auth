import type { Logger } from "./shared/cli/logger.js";
import type { ParsedProjectNpmrc } from "./types.js";

/** The host of Azure DevOps feeds, eg `https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/` */
const azureDevOpsHost = "pkgs.dev.azure.com";

/**
 * The older host of Azure DevOps feeds, eg `https://johnnyreilly.pkgs.visualstudio.com/_packaging/feed/npm/registry/`
 *
 * An organization name is letters, digits and hyphens. Nothing else is allowed
 * in its place: npm expands `${VAR}` when it loads an .npmrc, so a host of
 * `${VAR}.pkgs.visualstudio.com` could become any host at all
 */
const azureDevOpsLegacyHost = /^[a-z\d-]+\.pkgs\.visualstudio\.com$/;

/**
 * How to refer, in output, to a registry which is not accepted as an Azure
 * DevOps Services feed: by its host alone, without any path, query or
 * credentials from the URL
 */
export function describeRefusedRegistry(registry: string): string {
	const url = parseUrl(registry);

	// with one of these in it, npm and `new URL()` can disagree about the host
	if (!url || hasBackslashOrControlCharacter(registry)) {
		return "an unreadable URL";
	}

	// at the right host, but refused for how it is written (a port, credentials,
	// http, …): naming the host alone would read as a contradiction
	return isAzureDevOpsHost(url.hostname)
		? `${url.hostname} (not written as https://${url.hostname}/…)`
		: url.host;
}

/**
 * How to refer to a registry in output: in full when it is an Azure DevOps
 * Services feed (which cannot hold credentials), otherwise by its host alone
 */
export function describeRegistry(registry: string): string {
	return isAzureDevOpsRegistry(registry)
		? registry
		: describeRefusedRegistry(registry);
}

/**
 * Is the registry an Azure DevOps Services feed? (A feed on any other host,
 * an on-premises Azure DevOps Server included, is not.)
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

	if (!isAzureDevOpsHost(url.hostname)) {
		return false;
	}

	// What is written to the user .npmrc is the text of the registry, not the
	// parsed URL, and npm does not read that text as `new URL()` does: it first
	// un-escapes `\;` and `\#`, and expands `${VAR}`. So parsing to the right
	// host is not enough. The text must hold no backslash and no control
	// character (a line break would put what follows it on a line of its own),
	// and it must start with the accepted host, exactly. Together those fix the
	// host of every key written from it, whatever npm does with the rest
	return (
		!hasBackslashOrControlCharacter(registry) &&
		registry.toLowerCase().startsWith(`https://${url.hostname}/`)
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
			`The registry at ${describeRefusedRegistry(registry)} is not an Azure DevOps Services feed; expected a URL that starts https://${azureDevOpsHost}/ or https://ORGANIZATION.pkgs.visualstudio.com/`,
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

function hasBackslashOrControlCharacter(value: string): boolean {
	return /[\\\p{Cc}]/u.test(value);
}

function isAzureDevOpsHost(hostname: string): boolean {
	return hostname === azureDevOpsHost || azureDevOpsLegacyHost.test(hostname);
}

function parseUrl(value: string): undefined | URL {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}
