import { describe, expect, it, vi } from "vitest";

import {
	describeRegistry,
	isAzureDevOpsRegistry,
	makeParsedProjectNpmrcFromRegistry,
} from "./projectNpmrcShared.js";

const logger = { error: vi.fn(), info: vi.fn() };

describe("isAzureDevOpsRegistry", () => {
	it.each([
		"https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
		"https://pkgs.dev.azure.com/johnnyreilly/project-name/_packaging/project-feed-name/npm/registry/",
		"https://PKGS.DEV.AZURE.COM/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
		"https://johnnyreilly.pkgs.visualstudio.com/_packaging/organization-feed-name/npm/registry/",
	])("accepts the Azure DevOps feed %s", (registry) => {
		expect(isAzureDevOpsRegistry(registry)).toBe(true);
	});

	it.each([
		// other registries a project .npmrc commonly lists
		"https://registry.npmjs.org/",
		"https://npm.pkg.github.com/",
		"https://artifactory.example.com/artifactory/api/npm/npm-remote/",
		// not https
		"http://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
		"stuff",
		"",
		// hosts that only look like Azure DevOps
		"https://pkgs.dev.azure.com.example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://example.com/pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com@example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://notpkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com./johnnyreilly/_packaging/feed/npm/registry/",
		"https://johnnyreilly.pkgs.visualstudio.com.example.com/_packaging/feed/npm/registry/",
		"https://examplepkgs.visualstudio.com/_packaging/feed/npm/registry/",
		"https://pkgs.visualstudio.com/_packaging/feed/npm/registry/",
		"https://example.com/johnnyreilly.pkgs.visualstudio.com/_packaging/feed/npm/registry/",
		// npm expands ${VAR} when it loads an .npmrc, so this host is whatever the environment says
		"https://${FOO}.pkgs.visualstudio.com/_packaging/feed/npm/registry/",
		"https://johnny_reilly.pkgs.visualstudio.com/_packaging/feed/npm/registry/",
		// npm un-escapes \; when it loads an .npmrc, so it reads these as a host under example.com
		"https://pkgs.dev.azure.com\\;.evil.example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://johnnyreilly.pkgs.visualstudio.com\\;.evil.example.com/_packaging/feed/npm/registry/",
		// a backslash has no place in a feed URL, wherever it is
		"https://pkgs.dev.azure.com\\@evil.example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com/johnnyreilly\\;/_packaging/feed/npm/registry/",
		// the text must start with the host exactly, not only parse to it
		"https://pkgs.dev.azure%2ecom/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.\tazure.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com:443/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com:8443/johnnyreilly/_packaging/feed/npm/registry/",
		"https:pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com",
		// a line break would put whatever follows it on a line of its own in the user .npmrc
		"https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/\n//evil.example.com/",
		"https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/\r//evil.example.com/",
		"https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/\u0000",
		// credentials in the URL are never part of an Azure DevOps feed URL
		"https://user:secret@pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
	])("rejects %s", (registry) => {
		expect(isAzureDevOpsRegistry(registry)).toBe(false);
	});
});

describe("describeRegistry", () => {
	it("gives an Azure DevOps feed in full", () => {
		expect(
			describeRegistry(
				"https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
			),
		).toBe(
			"https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
		);
	});

	it.each([
		[
			"https://user:secret@artifactory.example.com/artifactory/api/npm/npm-remote/",
			"artifactory.example.com",
		],
		[
			"https://user:secret@pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
			"pkgs.dev.azure.com (not written as https://pkgs.dev.azure.com/…)",
		],
		[
			"https://pkgs.dev.azure.com:443/johnnyreilly/_packaging/feed/npm/registry/",
			"pkgs.dev.azure.com (not written as https://pkgs.dev.azure.com/…)",
		],
		[
			"http://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
			"pkgs.dev.azure.com (not written as https://pkgs.dev.azure.com/…)",
		],
		[
			"https://johnnyreilly.pkgs.visualstudio.com:443/_packaging/feed/npm/registry/",
			"johnnyreilly.pkgs.visualstudio.com (not written as https://johnnyreilly.pkgs.visualstudio.com/…)",
		],
		[
			"https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/\n//evil.example.com/",
			"an unreadable URL",
		],
		["https://registry.npmjs.org/", "registry.npmjs.org"],
		["stuff", "an unreadable URL"],
		[
			"https://pkgs.dev.azure.com\\;.evil.example.com/johnnyreilly/_packaging/feed/npm/registry/",
			"an unreadable URL",
		],
	])("describes %s without its path or credentials", (registry, expected) => {
		expect(describeRegistry(registry)).toBe(expected);
	});
});

describe("makeParsedProjectNpmrcFromRegistry", () => {
	it("refuses a registry that is not an Azure DevOps feed", () => {
		expect(() =>
			makeParsedProjectNpmrcFromRegistry({
				logger,
				registry:
					"https://artifactory.example.com/artifactory/api/npm/npm-remote/",
			}),
		).toThrow(
			"The registry at artifactory.example.com is not an Azure DevOps Services feed",
		);
	});

	it("says how the URL must start when it is at the right host but not written as a feed URL", () => {
		expect(() =>
			makeParsedProjectNpmrcFromRegistry({
				logger,
				registry:
					"https://pkgs.dev.azure.com:443/johnnyreilly/_packaging/feed/npm/registry/",
			}),
		).toThrow(
			"The registry at pkgs.dev.azure.com (not written as https://pkgs.dev.azure.com/…) is not an Azure DevOps Services feed; expected a URL that starts https://pkgs.dev.azure.com/ or https://ORGANIZATION.pkgs.visualstudio.com/",
		);
	});

	it("does not repeat credentials from the registry URL in its error", () => {
		let message = "";
		try {
			makeParsedProjectNpmrcFromRegistry({
				logger,
				registry:
					"https://user:secret@artifactory.example.com/artifactory/api/npm/npm-remote/",
			});
		} catch (error) {
			message = (error as Error).message;
		}

		expect(message).toContain("artifactory.example.com");
		expect(message).not.toContain("secret");
	});

	it("still parses a registry at the older visualstudio.com host", () => {
		const result = makeParsedProjectNpmrcFromRegistry({
			logger,
			registry:
				"https://johnnyreilly.pkgs.visualstudio.com/_packaging/organization-feed-name/npm/registry/",
		});

		expect(result.urlWithoutRegistryAtStart).toBe(
			"//johnnyreilly.pkgs.visualstudio.com/_packaging/organization-feed-name/npm/registry/",
		);
	});
});
