import { execa } from "execa";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";

import { createUserNpmrc } from "./createUserNpmrc.js";
import { makeParsedProjectNpmrcFromRegistry } from "./projectNpmrcShared.js";
import { writeNpmrc } from "./writeNpmrc.js";

// These tests check the whole point of the tool from the other side: that a
// real npm, and a real pnpm, given the user .npmrc this tool writes, send the
// token to the feed and can install from it.
//
// Nothing here reaches Azure DevOps, or anything but this machine. The feed is
// a registry served from 127.0.0.1 by this file, which answers only requests
// that carry the credentials, and the home directory is a temporary one.
const home = vi.hoisted(() => ({ directory: "", real: "" }));

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();

	home.real = actual.homedir();

	const homedir = () => home.directory;

	return { ...actual, default: { ...actual, homedir }, homedir };
});

const organization = "acme";
const pat = "made-up-pat";
const packageName = "fake-package";
const packageVersion = "1.0.0";
const packageJson = JSON.stringify({
	name: packageName,
	version: packageVersion,
});

/** The path of an Azure DevOps feed, eg `https://pkgs.dev.azure.com/acme/_packaging/my-feed/npm/registry/` */
const feedPath = `/${organization}/_packaging/my-feed/npm/registry/`;
const packumentPath = `${feedPath}${packageName}`;
const tarballPath = `${feedPath}${packageName}/-/${packageName}-${packageVersion}.tgz`;

/** What a client sends when it has read the username and password this tool writes */
const expectedAuthorization = `Basic ${Buffer.from(`${organization}:${pat}`).toString("base64")}`;

/** A gzipped tar archive holding a single file, which is all a package needs to be */
function makeTarball(fileName: string, content: string): Buffer {
	const body = Buffer.from(content);
	const header = Buffer.alloc(512);

	header.write(fileName, 0);
	header.write("0000644\0", 100); // mode
	header.write("0000000\0", 108); // owner
	header.write("0000000\0", 116); // group
	header.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124); // size
	header.write("00000000000\0", 136); // modified
	header.write("        ", 148); // checksum, as spaces while it is calculated
	header.write("0", 156); // a regular file
	header.write("ustar\x0000", 257);

	const checksum = header.reduce((sum, byte) => sum + byte, 0);
	header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148);

	return gzipSync(
		Buffer.concat([
			header,
			body,
			Buffer.alloc((512 - (body.length % 512)) % 512),
			// the end of the archive
			Buffer.alloc(1024),
		]),
	);
}

const tarball = makeTarball("package/package.json", packageJson);

interface SeenRequest {
	authorization: string | undefined;
	path: string | undefined;
}

// Windows has no HOME for a client to take its user .npmrc from, and npm and
// pnpm are batch files there, so this would need to be a different test
describe.skipIf(process.platform === "win32")(
	"the user .npmrc, as read by a real client",
	() => {
		const logger = { error: vi.fn(), info: vi.fn() };
		const server = createServer(respond);

		let origin = "";
		let requests: SeenRequest[] = [];
		let workDirectory = "";
		let projectDirectory = "";

		function respond(request: IncomingMessage, response: ServerResponse) {
			const { authorization } = request.headers;

			requests.push({ authorization, path: request.url });

			// as a feed does: nothing at all without the credentials
			if (authorization !== expectedAuthorization) {
				response.writeHead(401, { "www-authenticate": "Basic" }).end();
				return;
			}

			if (request.url === packumentPath) {
				const published = "2020-01-01T00:00:00.000Z";

				response.writeHead(200, { "content-type": "application/json" }).end(
					JSON.stringify({
						"dist-tags": { latest: packageVersion },
						modified: published,
						name: packageName,
						time: {
							created: published,
							modified: published,
							[packageVersion]: published,
						},
						versions: {
							[packageVersion]: {
								dist: {
									integrity: `sha512-${createHash("sha512").update(tarball).digest("base64")}`,
									shasum: createHash("sha1").update(tarball).digest("hex"),
									tarball: `${origin}${tarballPath}`,
								},
								name: packageName,
								version: packageVersion,
							},
						},
					}),
				);
				return;
			}

			if (request.url === tarballPath) {
				response
					.writeHead(200, { "content-type": "application/octet-stream" })
					.end(tarball);
				return;
			}

			response.writeHead(404).end();
		}

		/** Run a client as a user would, but knowing only about the temporary home directory */
		async function install(client: "npm" | "pnpm") {
			const flags = {
				npm: [
					"--no-audit",
					"--no-fund",
					"--cache",
					path.join(workDirectory, "npm-cache"),
				],
				pnpm: [
					"--store-dir",
					path.join(workDirectory, "pnpm-store"),
					"--cache-dir",
					path.join(workDirectory, "pnpm-cache"),
				],
			};

			const { all, exitCode } = await execa(
				client,
				["install", "--ignore-scripts", ...flags[client]],
				{
					all: true,
					cwd: projectDirectory,
					env: {
						// If pnpm is run through Corepack, it must not go and download
						// one: that is forbidden outright, and Corepack is told where
						// the pnpm it has already installed is, which it would otherwise
						// look for in the temporary home directory
						COREPACK_ENABLE_NETWORK: "0",
						COREPACK_HOME:
							process.env.COREPACK_HOME ??
							path.join(
								process.env.XDG_CACHE_HOME ?? path.join(home.real, ".cache"),
								"node",
								"corepack",
							),
						HOME: home.directory,
						npm_config_update_notifier: "false",
						PATH: process.env.PATH,
						pnpm_config_update_notifier: "false",
					},
					// nothing from the environment these tests run in: no proxy, no
					// token, no configuration of the package manager that runs them
					extendEnv: false,
					reject: false,
				},
			);

			// the output is here to be shown when an expectation of the exit code
			// is not met
			return { exitCode, output: all };
		}

		/** The auth block for the feed, made as the tool makes it, then written as the tool writes it */
		async function writeUserNpmrc() {
			// The parsing is that of a real feed's URL. Only then is the host
			// swapped for the local one, which the tool itself would (rightly)
			// refuse to write a token against
			const parsed = makeParsedProjectNpmrcFromRegistry({
				logger,
				registry: `https://pkgs.dev.azure.com${feedPath}`,
			});
			const local = (url: string) =>
				url.replace("//pkgs.dev.azure.com/", `//${new URL(origin).host}/`);

			await writeNpmrc({
				logger,
				npmrc: createUserNpmrc({
					parsedProjectNpmrc: {
						...parsed,
						urlWithoutRegistryAtEnd: local(parsed.urlWithoutRegistryAtEnd),
						urlWithoutRegistryAtStart: local(parsed.urlWithoutRegistryAtStart),
					},
					pat,
				}),
			});
		}

		beforeAll(async () => {
			await new Promise<void>((resolve) => {
				server.listen(0, "127.0.0.1", resolve);
			});

			const address = server.address();

			if (address === null || typeof address === "string") {
				throw new Error("The local registry has no port");
			}

			origin = `http://127.0.0.1:${address.port.toString()}`;
		});

		afterAll(async () => {
			await new Promise((resolve) => server.close(resolve));
		});

		beforeEach(async () => {
			requests = [];
			workDirectory = await mkdtemp(path.join(tmpdir(), "azdo-npm-auth-"));
			home.directory = path.join(workDirectory, "home");
			projectDirectory = path.join(workDirectory, "project");

			await mkdir(home.directory);
			await mkdir(projectDirectory);

			// a project as this tool expects to find one: its .npmrc names the feed
			await writeFile(
				path.join(projectDirectory, ".npmrc"),
				`registry=${origin}${feedPath}\n`,
			);
			await writeFile(
				path.join(projectDirectory, "package.json"),
				JSON.stringify({
					dependencies: { [packageName]: packageVersion },
					name: "project",
					private: true,
					version: "1.0.0",
				}),
			);
		});

		afterEach(async () => {
			await rm(workDirectory, { force: true, recursive: true });
		});

		it.each(["npm", "pnpm"] as const)(
			"lets %s install from the feed",
			async (client) => {
				await writeUserNpmrc();

				expect(await install(client)).toEqual({
					exitCode: 0,
					output: expect.any(String),
				});
				expect(
					await readFile(
						path.join(
							projectDirectory,
							"node_modules",
							packageName,
							"package.json",
						),
						"utf-8",
					),
				).toBe(packageJson);

				// both what describes the package and the package itself were asked
				// for, and nothing was asked for without the credentials
				expect(requests.map((request) => request.path)).toEqual(
					expect.arrayContaining([packumentPath, tarballPath]),
				);
				expect(requests.map((request) => request.authorization)).toEqual(
					requests.map(() => expectedAuthorization),
				);
			},
			60_000,
		);

		// without this, the tests above could pass against a registry that let
		// anyone in
		it.each(["npm", "pnpm"] as const)(
			"leaves %s unable to install when the user .npmrc has no token",
			async (client) => {
				expect(await install(client)).not.toMatchObject({ exitCode: 0 });
				expect(requests).not.toHaveLength(0);
				expect(requests.map((request) => request.authorization)).toEqual(
					requests.map(() => undefined),
				);
			},
			60_000,
		);
	},
);
