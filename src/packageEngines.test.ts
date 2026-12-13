import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface PackageJson {
	dependencies?: Record<string, string>;
	engines?: { node?: string };
}

type Version = [major: number, minor: number, patch: number];

const repositoryRoot = new URL("../", import.meta.url);

/**
 * Whether every Node.js version from `minimum` upwards satisfies `range`.
 *
 * That is only so when one `||` alternative of the range is an open-ended
 * `>=x` with `x` no higher than `minimum`. An alternative with an upper bound,
 * such as `^18.19.0`, cannot hold every later version.
 */
function allowsEverythingFrom(minimum: string, range: string): boolean {
	return range.split("||").some((alternative) => {
		const match = /^>=\s*(\d+(?:\.\d+){0,2})$/.exec(alternative.trim());

		return (
			match !== null && isAtMost(parseVersion(match[1]), parseVersion(minimum))
		);
	});
}

function isAtMost(version: Version, limit: Version): boolean {
	for (let index = 0; index < version.length; index++) {
		if (version[index] !== limit[index]) {
			return version[index] < limit[index];
		}
	}

	return true;
}

/** Turns `20`, `20.12` or `20.12.0` into `[20, 12, 0]`. */
function parseVersion(version: string): Version {
	const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);

	return [major, minor, patch];
}

function readPackageJson(relativePath: string): PackageJson {
	return JSON.parse(
		readFileSync(new URL(relativePath, repositoryRoot), "utf8"),
	) as PackageJson;
}

const packageJson = readPackageJson("package.json");
const declaredRange = packageJson.engines?.node ?? "";
const declaredMinimum = declaredRange.replace(/^>=/, "");

const dependencyRanges = Object.keys(packageJson.dependencies ?? {})
	.map((name): [name: string, range: string | undefined] => [
		name,
		readPackageJson(`node_modules/${name}/package.json`).engines?.node,
	])
	.filter((entry): entry is [string, string] => entry[1] !== undefined);

describe("allowsEverythingFrom", () => {
	it.each([
		["20.12.0", ">=8"],
		["20.12.0", ">= 20.12.0"],
		["20.12.0", ">=20.0.0"],
		["20.12.0", "^18.19.0 || >=20.5.0"],
		["20.12.0", "^12.17.0 || ^14.13 || >=16.0.0"],
	])("accepts a minimum of %s for the range %s", (minimum, range) => {
		expect(allowsEverythingFrom(minimum, range)).toBe(true);
	});

	it.each([
		["18.3.0", ">= 20.12.0"],
		["18.3.0", "^18.19.0 || >=20.5.0"],
		["20.11.1", ">= 20.12.0"],
		["20.12.0", "^20.12.0"],
		["20.12.0", "^20.19.0 || ^22.12.0 || >=24.0.0"],
	])("rejects a minimum of %s for the range %s", (minimum, range) => {
		expect(allowsEverythingFrom(minimum, range)).toBe(false);
	});
});

describe("the engines field of package.json", () => {
	it("declares an open-ended minimum Node.js version", () => {
		expect(declaredRange).toMatch(/^>=\d+\.\d+\.\d+$/);
	});

	it("is checked against at least one dependency", () => {
		expect(dependencyRanges).not.toHaveLength(0);
	});

	it.each(dependencyRanges)(
		"admits only Node.js versions that %s supports (%s)",
		(_name, range) => {
			expect(allowsEverythingFrom(declaredMinimum, range)).toBe(true);
		},
	);
});
