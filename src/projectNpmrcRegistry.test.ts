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
		"https://pkgs.dev.azure.com\\;.evil.example.com/johnnyreilly/_packaging/feed/npm/registry/",
		"https://pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/\n//evil.example.com/",
	])("errors on %s, which is not an Azure DevOps feed", (registry) => {
		expect(() =>
			projectNpmrcRegistry({
				logger: { error: vi.fn(), info: vi.fn() },
				registry,
			}),
		).toThrow("is not an Azure DevOps Services feed");
	});

	it("does not log credentials held in a refused registry URL", () => {
		const logger = { error: vi.fn(), info: vi.fn() };

		expect(() =>
			projectNpmrcRegistry({
				logger,
				registry:
					"https://user:secret@artifactory.example.com/artifactory/api/npm/npm-remote/",
			}),
		).toThrow("artifactory.example.com");

		const logged = [...logger.info.mock.calls, ...logger.error.mock.calls]
			.map(([message]) => String(message))
			.join("\n");
		expect(logged).toContain("artifactory.example.com");
		expect(logged).not.toContain("secret");
	});

	it("logs an Azure DevOps registry in full", () => {
		const logger = { error: vi.fn(), info: vi.fn() };

		projectNpmrcRegistry({
			logger,
			registry:
				"https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
		});

		expect(logger.info).toHaveBeenCalledWith(
			"Parsing from registry: https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
		);
	});
});
