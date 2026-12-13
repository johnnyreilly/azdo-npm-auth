import { describe, expect, it, vi } from "vitest";

import { parseNpmrcContent, projectNpmrcParse } from "./projectNpmrcParse.js";

const mockReadFile = vi.fn();

vi.mock("./shared/readFileSafe.js", () => ({
	get readFileSafe() {
		return mockReadFile;
	},
}));

describe("projectNpmrcParse", () => {
	it("outputs the expected structure on successful parse", async () => {
		mockReadFile.mockResolvedValue(`registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ 
                        
always-auth=true`);
		const result = await projectNpmrcParse({
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});
		expect(result).toMatchInlineSnapshot(`
			[
			  {
			    "fullRegistryMatch": "registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ ",
			    "organization": "johnnyreilly",
			    "scope": undefined,
			    "urlWithoutRegistryAtEnd": "//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/",
			    "urlWithoutRegistryAtStart": "//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
			  },
			]
		`);
	});

	it("outputs the expected structure on successful parse with org scope", async () => {
		mockReadFile.mockResolvedValue(`@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ 
                        
always-auth=true`);
		const result = await projectNpmrcParse({
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});
		expect(result).toMatchInlineSnapshot(`
			[
			  {
			    "fullRegistryMatch": "@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ ",
			    "organization": "johnnyreilly",
			    "scope": "@myorg",
			    "urlWithoutRegistryAtEnd": "//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/",
			    "urlWithoutRegistryAtStart": "//pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
			  },
			]
		`);
	});

	it("outputs the expected structure on successful parse of multiple organizations and combined organization and project feeds", async () => {
		mockReadFile.mockResolvedValue(`engine-strict=true
node-options=--max-old-space-size=8192

registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/project-name1/_packaging/project-feed-name/npm/registry/
@myorg-other:registry=https://pkgs.dev.azure.com/johnnyreilly/another-project-name/_packaging/different-project-feed-name/npm/registry/
                        
always-auth=true`);
		const result = await projectNpmrcParse({
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});
		expect(result).toMatchInlineSnapshot(`
			[
			  {
			    "fullRegistryMatch": "registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
			    "organization": "johnnyreilly",
			    "scope": undefined,
			    "urlWithoutRegistryAtEnd": "//pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/",
			    "urlWithoutRegistryAtStart": "//pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
			  },
			  {
			    "fullRegistryMatch": "@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/project-name1/_packaging/project-feed-name/npm/registry/",
			    "organization": "johnnyreilly",
			    "scope": "@myorg",
			    "urlWithoutRegistryAtEnd": "//pkgs.dev.azure.com/johnnyreilly/project-name1/_packaging/project-feed-name/npm/",
			    "urlWithoutRegistryAtStart": "//pkgs.dev.azure.com/johnnyreilly/project-name1/_packaging/project-feed-name/npm/registry/",
			  },
			  {
			    "fullRegistryMatch": "@myorg-other:registry=https://pkgs.dev.azure.com/johnnyreilly/another-project-name/_packaging/different-project-feed-name/npm/registry/",
			    "organization": "johnnyreilly",
			    "scope": "@myorg-other",
			    "urlWithoutRegistryAtEnd": "//pkgs.dev.azure.com/johnnyreilly/another-project-name/_packaging/different-project-feed-name/npm/",
			    "urlWithoutRegistryAtStart": "//pkgs.dev.azure.com/johnnyreilly/another-project-name/_packaging/different-project-feed-name/npm/registry/",
			  },
			]
		`);
	});

	it("errors on invalid content", async () => {
		mockReadFile.mockResolvedValue(`stuff`);
		await expect(() =>
			projectNpmrcParse({
				npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
			}),
		).rejects.toThrow("Unable to extract information from project .npmrc");
	});

	it("skips registries that are not Azure DevOps feeds, and says so", async () => {
		mockReadFile.mockResolvedValue(`registry=https://registry.npmjs.org/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/
@other:registry=https://artifactory.example.com/artifactory/api/npm/npm-remote/
@github:registry=https://npm.pkg.github.com/`);
		const logger = { error: vi.fn(), info: vi.fn() };

		const result = await projectNpmrcParse({
			logger,
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});

		expect(result).toEqual([
			{
				fullRegistryMatch:
					"@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
				organization: "johnnyreilly",
				scope: "@myorg",
				urlWithoutRegistryAtEnd:
					"//pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/",
				urlWithoutRegistryAtStart:
					"//pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/",
			},
		]);

		const logged = logger.info.mock.calls.map(([message]) => String(message));
		expect(logged).toContainEqual(
			expect.stringMatching(
				/Skipping.*registry\.npmjs\.org.*not an Azure DevOps Services feed/,
			),
		);
		expect(logged).toContainEqual(
			expect.stringMatching(/Skipping.*@other.*artifactory\.example\.com/),
		);
		expect(logged).toContainEqual(
			expect.stringMatching(/Skipping.*@github.*npm\.pkg\.github\.com/),
		);
	});

	it("skips hosts that only look like Azure DevOps", async () => {
		mockReadFile.mockResolvedValue(`registry=https://pkgs.dev.azure.com.example.com/johnnyreilly/_packaging/feed/npm/registry/
@a:registry=https://example.com/pkgs.dev.azure.com/johnnyreilly/_packaging/feed/npm/registry/
@b:registry=https://pkgs.dev.azure.com@example.com/johnnyreilly/_packaging/feed/npm/registry/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/`);

		const result = await projectNpmrcParse({
			logger: { error: vi.fn(), info: vi.fn() },
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});

		expect(result.map(({ scope }) => scope)).toEqual(["@myorg"]);
	});

	it("skips a registry that npm would read as another host once it un-escapes the line", async () => {
		mockReadFile.mockResolvedValue(`registry=https://pkgs.dev.azure.com\\;.evil.example.com/johnnyreilly/_packaging/feed/npm/registry/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/`);
		const logger = { error: vi.fn(), info: vi.fn() };

		const result = await projectNpmrcParse({
			logger,
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});

		expect(result.map(({ scope }) => scope)).toEqual(["@myorg"]);
		expect(
			logger.info.mock.calls.map(([message]) => String(message)),
		).toContainEqual(expect.stringMatching(/^Skipping the registry at /));
	});

	it("says why a registry at the right host is skipped when it is not written as a feed URL", async () => {
		mockReadFile.mockResolvedValue(`@f:registry=https://pkgs.dev.azure.com:443/johnnyreilly/_packaging/feed/npm/registry/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/`);
		const logger = { error: vi.fn(), info: vi.fn() };

		const result = await projectNpmrcParse({
			logger,
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});

		expect(result.map(({ scope }) => scope)).toEqual(["@myorg"]);
		expect(
			logger.info.mock.calls.map(([message]) => String(message)),
		).toContainEqual(
			expect.stringContaining(
				"Skipping the @f registry at pkgs.dev.azure.com (not written as https://pkgs.dev.azure.com/…): it is not an Azure DevOps Services feed",
			),
		);
	});

	it("does not log credentials held in a skipped registry URL", async () => {
		mockReadFile.mockResolvedValue(`registry=https://user:secret@artifactory.example.com/artifactory/api/npm/npm-remote/
@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/organization-feed-name/npm/registry/`);
		const logger = { error: vi.fn(), info: vi.fn() };

		await projectNpmrcParse({
			logger,
			npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
		});

		const logged = [...logger.info.mock.calls, ...logger.error.mock.calls]
			.map(([message]) => String(message))
			.join("\n");
		expect(logged).toContain("artifactory.example.com");
		expect(logged).not.toContain("secret");
	});

	it("errors when no registry in the file is an Azure DevOps feed", async () => {
		mockReadFile.mockResolvedValue(`registry=https://registry.npmjs.org/
@other:registry=https://artifactory.example.com/artifactory/api/npm/npm-remote/`);

		await expect(() =>
			projectNpmrcParse({
				logger: { error: vi.fn(), info: vi.fn() },
				npmrcPath: "/home/john/code/github/azdo-npm-auth/.npmrc",
			}),
		).rejects.toThrow(
			"No Azure DevOps Services registry found in project .npmrc",
		);
	});
});

describe("parseNpmrcContent", () => {
	it("outputs the expected registry on successful parse", () => {
		const result =
			parseNpmrcContent(`registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ 
                        
always-auth=true`);
		expect(result).toMatchInlineSnapshot(`
			[
			  {
			    "fullRegistryMatch": "registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ ",
			    "registry": "https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
			    "scope": undefined,
			  },
			]
		`);
	});

	it("outputs the expected registry on successful parse with org scope", () => {
		const result =
			parseNpmrcContent(`@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ 
                        
always-auth=true`);
		expect(result).toMatchInlineSnapshot(`
			[
			  {
			    "fullRegistryMatch": "@myorg:registry=https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/ ",
			    "registry": "https://pkgs.dev.azure.com/johnnyreilly/_packaging/npmrc-script-organization/npm/registry/",
			    "scope": "@myorg",
			  },
			]
		`);
	});

	it("errors on invalid content", () => {
		expect(() => parseNpmrcContent(`stuff`)).toThrow(
			"Unable to extract information from project .npmrc",
		);
	});
});
