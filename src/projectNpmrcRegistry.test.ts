import { describe, expect, it, vi } from "vitest";

import { projectNpmrcRegistry } from "./projectNpmrcRegistry.js";

describe("projectNpmrcRegistry", () => {
	it("outputs the expected structure on successful parse", () => {
		const result = projectNpmrcRegistry({
			registry:
				"https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
		});
		expect(result).toEqual({
			organization: "johnnyreilly",
			urlWithoutRegistryAtEnd:
				"//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/",
			urlWithoutRegistryAtStart:
				"//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
		});
	});

	it("errors on invalid content", () => {
		expect(() =>
			projectNpmrcRegistry({
				registry: "stuff",
			}),
		).toThrow("Unable to extract information");
	});

	it.each([
		"https://registry.npmjs.org/",
		"https://artifactory.example.com/artifactory/api/npm/npm-remote/",
		"https://pkgs.dev.azure.com.example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://example.com/pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/",
	])("errors on %s, which is not an Azure DevOps feed", (registry) => {
		expect(() =>
			projectNpmrcRegistry({
				logger: { error: vi.fn(), info: vi.fn() },
				registry,
			}),
		).toThrow("is not an Azure DevOps feed");
	});
});
