import {
	chmod,
	mkdtemp,
	readFile,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import os, { homedir, tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeNpmrc } from "./writeNpmrc.js";

// These tests write real files, so that the permissions asserted are the ones
// the operating system reports. The home directory is a temporary directory:
// the real one is never touched, however the code under test imports homedir.
const home = vi.hoisted(() => ({ directory: "" }));

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();

	const homedir = () => home.directory;

	return { ...actual, default: { ...actual, homedir }, homedir };
});

const authBlock = `; begin auth token
//pkgs.dev.azure.com/johnnyreilly/_packaging/my-feed/npm/registry/:username=johnnyreilly
//pkgs.dev.azure.com/johnnyreilly/_packaging/my-feed/npm/registry/:_password=dGVzdA==
//pkgs.dev.azure.com/johnnyreilly/_packaging/my-feed/npm/registry/:email=test@example.com
; end auth token
`;

// Windows has no owner / group / other permission bits to assert on
describe.skipIf(process.platform === "win32")("writeNpmrc permissions", () => {
	const logger = { error: vi.fn(), info: vi.fn() };

	async function modeOf(filePath: string) {
		return ((await stat(filePath)).mode & 0o777).toString(8);
	}

	beforeEach(async () => {
		home.directory = await mkdtemp(path.join(tmpdir(), "azdo-npm-auth-"));
	});

	afterEach(async () => {
		await rm(home.directory, { force: true, recursive: true });
	});

	it("stands in for the home directory, whichever way it is imported", () => {
		expect(os.homedir()).toBe(home.directory);
		expect(homedir()).toBe(home.directory);
	});

	it("creates the user .npmrc readable and writable by its owner only", async () => {
		const userNpmrcPath = path.join(home.directory, ".npmrc");

		await writeNpmrc({ logger, npmrc: authBlock });

		expect(await readFile(userNpmrcPath, "utf-8")).toBe(authBlock);
		expect(await modeOf(userNpmrcPath)).toBe("600");
	});

	it("restricts an existing user .npmrc that other users could read", async () => {
		const userNpmrcPath = path.join(home.directory, ".npmrc");
		await writeFile(userNpmrcPath, "engine-strict=true\n");
		await chmod(userNpmrcPath, 0o644);

		await writeNpmrc({ logger, npmrc: authBlock });

		expect(await readFile(userNpmrcPath, "utf-8")).toBe(
			`engine-strict=true\n\n${authBlock}`,
		);
		expect(await modeOf(userNpmrcPath)).toBe("600");
	});

	it("leaves an existing user .npmrc that is already restricted as it is", async () => {
		const userNpmrcPath = path.join(home.directory, ".npmrc");
		await writeFile(userNpmrcPath, "engine-strict=true\n");
		await chmod(userNpmrcPath, 0o600);

		await writeNpmrc({ logger, npmrc: authBlock });

		expect(await modeOf(userNpmrcPath)).toBe("600");
		expect(logger.error).not.toHaveBeenCalled();
	});
});
