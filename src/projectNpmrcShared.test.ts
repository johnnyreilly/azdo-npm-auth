import { describe, expect, it, vi } from "vitest";

import {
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
		// credentials in the URL are never part of an Azure DevOps feed URL
		"https://user:secret@pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
	])("rejects %s", (registry) => {
		expect(isAzureDevOpsRegistry(registry)).toBe(false);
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
		).toThrow("is not an Azure DevOps feed");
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
