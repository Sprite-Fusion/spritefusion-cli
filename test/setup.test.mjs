// Node
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";

// Utils
import { main, parseArgs } from "../src/cli.mjs";
import { addJsonEntry, appendTomlTable, hasTomlTable } from "../src/config.mjs";
import { skillsAddArgs } from "../src/skills.mjs";

// Variables
const URL = "https://www.spritefusion.com/mcp";
const roots = [];
let home, bin, log;

// Stand-ins for the claude, codex, and npx commands: they record their arguments,
// and `mcp add` writes the config the real tool would, so a second run finds it.
function fakeCommands({ pluginInstalled = false } = {}) {
	const script = (body) => `#!/bin/sh\necho "$(basename "$0") $*" >> "${log}"\n${body}\n`;
	const files = {
		claude: script(`
if [ "$1" = "plugin" ]; then echo '${pluginInstalled ? '[{"id":"spritefusion@spritefusion"}]' : "[]"}'; fi
if [ "$1" = "mcp" ] && [ "$2" = "add" ]; then echo '{"mcpServers":{"spritefusion":{"type":"http","url":"${URL}"}}}' > "${home}/.claude.json"; fi`),
		codex: script(`
if [ "$1" = "mcp" ] && [ "$2" = "add" ]; then mkdir -p "${home}/.codex"; printf '[mcp_servers.spritefusion]\\nurl = "${URL}"\\n' >> "${home}/.codex/config.toml"; fi`),
		npx: script(""),
	};
	for (const [name, body] of Object.entries(files)) {
		writeFileSync(join(bin, name), body);
		chmodSync(join(bin, name), 0o755);
	}
}

function testEnv() {
	return { home, platform: "linux", appData: join(home, "AppData"), xdgConfig: join(home, ".config"), path: [bin] };
}

function testIo() {
	const lines = [];
	return { lines, interactive: false, log: (line = "") => lines.push(line), ask: async () => "" };
}

const readJson = (...parts) => JSON.parse(readFileSync(join(home, ...parts), "utf8"));
const calls = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []);

beforeEach(() => {
	const root = mkdtempSync(join(tmpdir(), "spritefusion-cli-"));
	roots.push(root);
	home = join(root, "home");
	bin = join(root, "bin");
	log = join(root, "calls.log");
	mkdirSync(home, { recursive: true });
	mkdirSync(bin, { recursive: true });
});

after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

describe("parseArgs", () => {
	test("reads commands and flags", () => {
		assert.deepEqual(parseArgs(["skills", "--dry-run", "-c", "cursor,codex", "--client=vscode"]), {
			command: "skills",
			yes: false,
			dryRun: true,
			skills: true,
			clientIds: ["cursor", "codex", "vscode"],
		});
		assert.equal(parseArgs(["--yes", "--no-skills"]).skills, false);
		assert.match(parseArgs(["--nope"]).error, /Unknown option/);
		assert.match(parseArgs(["--client"]).error, /needs a value/);
	});
});

describe("config files", () => {
	test("adds an entry and keeps the rest of the file", () => {
		const file = join(home, "settings.json");
		writeFileSync(file, JSON.stringify({ theme: "dark", mcpServers: { other: { url: "https://example.com" } } }));
		assert.equal(addJsonEntry(file, ["mcpServers", "spritefusion"], { httpUrl: URL }).status, "added");
		assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
			theme: "dark",
			mcpServers: { other: { url: "https://example.com" }, spritefusion: { httpUrl: URL } },
		});
		assert.ok(existsSync(file + ".spritefusion-backup"));
	});

	test("leaves an existing entry alone", () => {
		const file = join(home, "mcp.json");
		const original = JSON.stringify({ mcpServers: { spritefusion: { url: "http://localhost:5173/mcp" } } });
		writeFileSync(file, original);
		assert.equal(addJsonEntry(file, ["mcpServers", "spritefusion"], { url: URL }).status, "exists");
		assert.equal(readFileSync(file, "utf8"), original);
	});

	test("never rewrites a file that isn't plain JSON", () => {
		const file = join(home, "mcp.json");
		const original = '{\n  // my servers\n  "servers": {}\n}';
		writeFileSync(file, original);
		assert.equal(addJsonEntry(file, ["servers", "spritefusion"], { url: URL }).status, "manual");
		assert.equal(readFileSync(file, "utf8"), original);
	});

	test("finds and appends TOML tables", () => {
		const file = join(home, "config.toml");
		writeFileSync(file, 'model = "x"');
		assert.equal(hasTomlTable(file, "mcp_servers.spritefusion"), false);
		appendTomlTable(file, "mcp_servers.spritefusion", { url: URL });
		assert.equal(readFileSync(file, "utf8"), `model = "x"\n\n[mcp_servers.spritefusion]\nurl = "${URL}"\n`);
		assert.equal(hasTomlTable(file, "mcp_servers.spritefusion"), true);
		writeFileSync(file, '[ mcp_servers."spritefusion" ]\nurl = "x"\n');
		assert.equal(hasTomlTable(file, "mcp_servers.spritefusion"), true);
	});
});

describe("setup", () => {
	function agentsOnMachine() {
		mkdirSync(join(home, ".cursor"));
		mkdirSync(join(home, ".codeium", "windsurf"), { recursive: true });
		mkdirSync(join(home, ".gemini"));
		writeFileSync(join(home, ".gemini", "settings.json"), JSON.stringify({ theme: "Dracula" }));
		mkdirSync(join(home, ".config", "opencode"), { recursive: true });
	}

	test("connects every agent found and adds the skills", async () => {
		agentsOnMachine();
		fakeCommands();
		const io = testIo();
		assert.equal(await main(["--yes"], testEnv(), io), 0);

		assert.deepEqual(readJson(".cursor", "mcp.json"), { mcpServers: { spritefusion: { url: URL } } });
		assert.deepEqual(readJson(".config", "devin", "mcp_config.json"), { mcpServers: { spritefusion: { url: URL } } });
		assert.deepEqual(readJson(".gemini", "settings.json"), { theme: "Dracula", mcpServers: { spritefusion: { httpUrl: URL } } });
		assert.deepEqual(readJson(".config", "opencode", "opencode.json"), {
			$schema: "https://opencode.ai/config.json",
			mcp: { spritefusion: { type: "remote", url: URL, enabled: true } },
		});
		assert.ok(calls().includes(`claude mcp add --transport http --scope user spritefusion ${URL}`));
		assert.ok(calls().includes(`codex mcp add spritefusion --url ${URL}`));
		assert.ok(calls().includes(`npx ${skillsAddArgs(["claude-code", "codex", "cursor", "windsurf", "gemini-cli", "opencode"]).join(" ")}`));
		assert.ok(io.lines.some((line) => line.includes("codex mcp login spritefusion")));
		assert.ok(io.lines.some((line) => line.includes("run /mcp")));
	});

	test("a second run changes nothing", async () => {
		agentsOnMachine();
		fakeCommands();
		await main(["--yes", "--no-skills"], testEnv(), testIo());
		const cursor = readFileSync(join(home, ".cursor", "mcp.json"), "utf8");
		writeFileSync(log, "");

		const io = testIo();
		await main(["--yes", "--no-skills"], testEnv(), io);
		assert.equal(io.lines.filter((line) => line.includes("already connected")).length, 6);
		assert.ok(!calls().some((call) => call.includes("mcp add")));
		assert.equal(readFileSync(join(home, ".cursor", "mcp.json"), "utf8"), cursor);
	});

	test("a dry run changes nothing", async () => {
		agentsOnMachine();
		fakeCommands();
		const io = testIo();
		assert.equal(await main(["--dry-run"], testEnv(), io), 0);
		assert.ok(!existsSync(join(home, ".cursor", "mcp.json")));
		assert.deepEqual(readJson(".gemini", "settings.json"), { theme: "Dracula" });
		assert.ok(!calls().some((call) => call.includes("mcp add") || call.startsWith("npx")));
		assert.ok(io.lines.some((line) => line.includes("would add it to")));
	});

	test("leaves Claude Code alone when the plugin is installed", async () => {
		fakeCommands({ pluginInstalled: true });
		const io = testIo();
		await main(["--yes", "--client", "claude-code"], testEnv(), io);
		assert.ok(!calls().some((call) => call.includes("mcp add")));
		assert.ok(!calls().some((call) => call.startsWith("npx")));
		assert.ok(io.lines.some((line) => line.includes("through the Sprite Fusion plugin")));
	});

	test("writes Codex's config when only the extension is installed", async () => {
		mkdirSync(join(home, ".codex"));
		const io = testIo();
		await main(["--yes", "--no-skills", "--client", "codex"], testEnv(), io);
		assert.equal(readFileSync(join(home, ".codex", "config.toml"), "utf8"), `[mcp_servers.spritefusion]\nurl = "${URL}"\n`);
		assert.ok(io.lines.some((line) => line.includes("select Authenticate")));
	});

	test("adds VS Code to Copilot's MCP file, and keeps an entry in its mcp.json", async () => {
		mkdirSync(join(home, ".config", "Code", "User"), { recursive: true });
		await main(["--yes", "--no-skills", "--client", "vscode"], testEnv(), testIo());
		assert.deepEqual(readJson(".copilot", "mcp-config.json"), { mcpServers: { spritefusion: { type: "http", url: URL, tools: ["*"] } } });

		rmSync(join(home, ".copilot"), { recursive: true });
		writeFileSync(join(home, ".config", "Code", "User", "mcp.json"), JSON.stringify({ servers: { spritefusion: { type: "http", url: URL } } }));
		const io = testIo();
		await main(["--yes", "--no-skills", "--client", "vscode"], testEnv(), io);
		assert.ok(!existsSync(join(home, ".copilot", "mcp-config.json")));
		assert.ok(io.lines.some((line) => line.includes("already connected in your VS Code mcp.json")));
	});

	test("explains instead of editing a commented OpenCode config", async () => {
		mkdirSync(join(home, ".config", "opencode"), { recursive: true });
		writeFileSync(join(home, ".config", "opencode", "opencode.jsonc"), "{ // mine\n}");
		const io = testIo();
		await main(["--yes", "--no-skills", "--client", "opencode"], testEnv(), io);
		assert.ok(!existsSync(join(home, ".config", "opencode", "opencode.json")));
		assert.ok(io.lines.some((line) => line.includes("left unchanged")));
	});

	test("rejects an unknown client", async () => {
		const io = testIo();
		assert.equal(await main(["--client", "notepad"], testEnv(), io), 1);
		assert.match(io.lines.join("\n"), /Unknown client: notepad/);
	});
});
