import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

interface PackageJson {
	exports: Record<string, { import: string; types: string }>;
	types: string;
}

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));

/** The path of a file relative to the repository, with `/` separators. */
function fromRoot(file: string): string {
	return path.relative(repositoryRoot, file).split(path.sep).join("/");
}

/** Reads `tsconfig.build.json` the way `tsc -p tsconfig.build.json` does. */
function readBuildConfig(): ts.ParsedCommandLine {
	const parsed = ts.getParsedCommandLineOfConfigFile(
		path.join(repositoryRoot, "tsconfig.build.json"),
		undefined,
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
				throw new Error(
					ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
				);
			},
		},
	);

	if (!parsed) {
		throw new Error("tsconfig.build.json could not be read");
	}

	return parsed;
}

/** The source file that the build compiles into a published `lib/` file. */
function sourceOf(published: string): string {
	return published
		.replace(/^(?:\.\.?\/)?lib\//, "src/")
		.replace(/(?:\.d\.ts|\.js)$/, ".ts");
}

const buildConfig = readBuildConfig();
const builtFiles = buildConfig.fileNames.map(fromRoot);

const sourceFiles = readdirSync(path.join(repositoryRoot, "src"), {
	recursive: true,
	withFileTypes: true,
})
	.filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
	.map((entry) => fromRoot(path.join(entry.parentPath, entry.name)));

const packageJson = JSON.parse(
	readFileSync(path.join(repositoryRoot, "package.json"), "utf8"),
) as PackageJson;

describe("tsconfig.build.json", () => {
	it("emits JavaScript and type declarations from src/ into lib/", () => {
		const {
			declaration,
			noEmit,
			outDir = "",
			rootDir = "",
		} = buildConfig.options;

		expect({
			declaration,
			noEmit,
			outDir: fromRoot(outDir),
			rootDir: fromRoot(rootDir),
		}).toEqual({
			declaration: true,
			noEmit: false,
			outDir: "lib",
			rootDir: "src",
		});
	});

	it("reports no errors", () => {
		expect(buildConfig.errors).toEqual([]);
	});

	it("builds no test files, so that none can be published", () => {
		expect(builtFiles.filter((file) => file.includes(".test."))).toEqual([]);
	});

	it("builds every source file that is not a test", () => {
		expect([...builtFiles].sort()).toEqual(
			sourceFiles.filter((file) => !file.includes(".test.")).sort(),
		);
	});

	it.each([
		["the import entry point", packageJson.exports["."].import],
		["the types entry point", packageJson.exports["."].types],
		["the top-level types field", packageJson.types],
	])("builds %s of package.json (%s)", (_name, published) => {
		expect(builtFiles).toContain(sourceOf(published));
	});

	it("builds the module that bin/index.js imports", () => {
		const binScript = readFileSync(
			path.join(repositoryRoot, "bin/index.js"),
			"utf8",
		);
		const imported = /from "(?<specifier>\.\.\/lib\/[^"]+)"/.exec(binScript)
			?.groups?.specifier;

		expect(imported).toBeDefined();
		expect(builtFiles).toContain(sourceOf(imported ?? ""));
	});
});
