import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The tooling a contributor uses and the tooling CI uses are set in several
// files. These tests keep those files saying the same thing.

const repositoryRoot = new URL("../", import.meta.url);

/** The text of a file, with the line endings Git has on Linux and macOS, however it was checked out */
function read(relativePath: string): string {
	return readFileSync(new URL(relativePath, repositoryRoot), "utf8").replaceAll(
		"\r\n",
		"\n",
	);
}

const packageJson = JSON.parse(read("package.json")) as {
	packageManager?: string;
};

/** The steps that every CI job starts with: they install pnpm and Node.js */
const prepareAction = read(".github/actions/prepare/action.yml");

const workflows = readdirSync(new URL(".github/workflows/", repositoryRoot))
	.filter((file) => /\.ya?ml$/.test(file))
	.map((file): [file: string, content: string] => [
		file,
		read(`.github/workflows/${file}`),
	]);

describe("the version of pnpm", () => {
	it("is named exactly, in the packageManager field of package.json", () => {
		expect(packageJson.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
	});

	it("is not named again in CI, which takes it from package.json", () => {
		expect(prepareAction).toContain("uses: pnpm/action-setup@");
		// `node-version:` is another matter: this is pnpm/action-setup's `version:`
		expect(prepareAction).not.toMatch(/^\s*version:/m);
	});
});

describe("the version of Node.js", () => {
	it("is the same in .nvmrc as in CI", () => {
		const inCI = /^\s*node-version: "(.+)"$/m.exec(prepareAction)?.[1];

		expect(inCI).toBeDefined();
		expect(read(".nvmrc").trim()).toBe(inCI);
	});
});

describe("the workflows", () => {
	it("are found", () => {
		expect(workflows.map(([file]) => file)).toContain("ci.yml");
	});

	it.each(workflows)(
		"%s says which permissions its jobs have",
		(_file, content) => {
			expect(content).toMatch(/^permissions:$/m);
		},
	);

	it("ci.yml lets its jobs read the repository, and nothing more", () => {
		const ci = read(".github/workflows/ci.yml");

		expect(ci).toMatch(/^permissions:\n {2}contents: read\n\n/m);
		// a job with a permissions block of its own would have those instead
		expect(ci).not.toMatch(/^[ \t]+permissions:/m);
	});
});
