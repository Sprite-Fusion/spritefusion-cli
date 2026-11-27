// Node
import { existsSync } from "node:fs";
import { join } from "node:path";

// Utils
import { addJsonEntry, appendTomlTable, hasTomlTable, readJson } from "./config.mjs";
import { run, which } from "./system.mjs";

// Variables
export const SERVER_NAME = "spritefusion";

function vscodeUserDir(env) {
	if (env.platform === "darwin") return join(env.home, "Library", "Application Support", "Code", "User");
	if (env.platform === "win32") return join(env.appData, "Code", "User");
	return join(env.xdgConfig, "Code", "User");
}

// GitHub Copilot's MCP file, which VS Code and Copilot CLI read. The VS Code profile mcp.json is the deprecated format.
function copilotMcpFile(env) {
	return join(env.copilotHome ?? join(env.home, ".copilot"), "mcp-config.json");
}

// Windsurf's Cascade reads the Devin config folder, which honors XDG_CONFIG_HOME.
function windsurfMcpFile(env) {
	return join(env.platform === "win32" ? env.appData : env.xdgConfig, "devin", "mcp_config.json");
}

// Claude Code: the CLI adds the server at user scope. Skipped when the Sprite Fusion plugin already brings it.
function configureClaudeCode(env, url, { dryRun }) {
	const claude = which(env, "claude");
	const plugins = run(env, claude, ["plugin", "list", "--json"]);
	if (plugins.ok && /"spritefusion@/.test(plugins.stdout)) return { status: "exists", note: "through the Sprite Fusion plugin", skills: false };
	if (readJson(join(env.claudeConfigDir ?? env.home, ".claude.json"))?.mcpServers?.[SERVER_NAME]) return { status: "exists" };
	if (dryRun) return { status: "added", command: `claude mcp add --transport http --scope user ${SERVER_NAME} ${url}` };
	const added = run(env, claude, ["mcp", "add", "--transport", "http", "--scope", "user", SERVER_NAME, url]);
	if (!added.ok) return { status: "failed", reason: added.stderr.trim() || "claude mcp add failed" };
	return { status: "added" };
}

// Codex: the CLI when it's installed, otherwise ~/.codex/config.toml, which the IDE extension and the ChatGPT app share.
function configureCodex(env, url, { dryRun }) {
	const file = join(env.home, ".codex", "config.toml");
	if (hasTomlTable(file, `mcp_servers.${SERVER_NAME}`)) return { status: "exists" };
	const codex = which(env, "codex");
	if (!codex) return appendTomlTable(file, `mcp_servers.${SERVER_NAME}`, { url }, { dryRun });
	if (dryRun) return { status: "added", command: `codex mcp add ${SERVER_NAME} --url ${url}` };
	const added = run(env, codex, ["mcp", "add", SERVER_NAME, "--url", url]);
	if (!added.ok) return { status: "failed", reason: added.stderr.trim() || "codex mcp add failed" };
	return { status: "added" };
}

// VS Code: an entry in the deprecated profile mcp.json still works, so it's left as it is.
function configureCopilot(env, url, { dryRun }) {
	if (readJson(join(vscodeUserDir(env), "mcp.json"))?.servers?.[SERVER_NAME]) return { status: "exists", note: "in your VS Code mcp.json" };
	return addJsonEntry(copilotMcpFile(env), ["mcpServers", SERVER_NAME], { type: "http", url, tools: ["*"] }, { dryRun });
}

// Windsurf: older installs kept their servers in ~/.codeium/windsurf.
function configureWindsurf(env, url, { dryRun }) {
	if (readJson(join(env.home, ".codeium", "windsurf", "mcp_config.json"))?.mcpServers?.[SERVER_NAME]) return { status: "exists" };
	return addJsonEntry(windsurfMcpFile(env), ["mcpServers", SERVER_NAME], { url }, { dryRun });
}

// OpenCode reads opencode.json or opencode.jsonc: only plain JSON is edited.
function configureOpenCode(env, url, { dryRun }) {
	const dir = join(env.xdgConfig, "opencode");
	if (!existsSync(join(dir, "opencode.json")) && existsSync(join(dir, "opencode.jsonc"))) {
		return { status: "manual", reason: `${join(dir, "opencode.jsonc")} has comments, so it was left unchanged` };
	}
	return addJsonEntry(join(dir, "opencode.json"), ["mcp", SERVER_NAME], { type: "remote", url, enabled: true }, {
		dryRun,
		newFile: { $schema: "https://opencode.ai/config.json" },
	});
}

// The agents the setup configures. Each signs in to Sprite Fusion with OAuth on first use: no API key.
// skillsAgent is the skills CLI's name for it; skillsDir is where its global skills live.
export function clients(env, url) {
	const codexInstalled = () => !!which(env, "codex");
	return [
		{
			id: "claude-code",
			name: "Claude Code",
			detect: () => !!which(env, "claude"),
			configure: (options) => configureClaudeCode(env, url, options),
			signIn: "In Claude Code, run /mcp, choose spritefusion, and sign in.",
			skillsAgent: "claude-code",
			skillsDir: join(env.claudeConfigDir ?? join(env.home, ".claude"), "skills"),
			manual: `claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`,
		},
		{
			id: "codex",
			name: "Codex",
			detect: () => codexInstalled() || existsSync(join(env.home, ".codex")),
			configure: (options) => configureCodex(env, url, options),
			signIn: codexInstalled() ? `Run: codex mcp login ${SERVER_NAME}` : "In the Codex extension or the ChatGPT app, select Authenticate when asked.",
			login: codexInstalled() ? { command: "codex", args: ["mcp", "login", SERVER_NAME] } : null,
			skillsAgent: "codex",
			skillsDir: join(env.home, ".agents", "skills"),
			manual: `codex mcp add ${SERVER_NAME} --url ${url}`,
		},
		{
			id: "cursor",
			name: "Cursor",
			detect: () => existsSync(join(env.home, ".cursor")) || !!which(env, "cursor"),
			configure: ({ dryRun }) => addJsonEntry(join(env.home, ".cursor", "mcp.json"), ["mcpServers", SERVER_NAME], { url }, { dryRun }),
			signIn: "In Cursor, open Customize in the sidebar, turn on spritefusion, and sign in when asked.",
			skillsAgent: "cursor",
			skillsDir: join(env.home, ".cursor", "skills"),
			manual: `~/.cursor/mcp.json: { "mcpServers": { "${SERVER_NAME}": { "url": "${url}" } } }`,
		},
		{
			id: "vscode",
			name: "VS Code and Copilot CLI",
			detect: () => existsSync(vscodeUserDir(env)) || !!which(env, "code") || !!which(env, "copilot"),
			configure: (options) => configureCopilot(env, url, options),
			signIn: "In VS Code, run Chat: Open Customizations and select MCP Servers. In spritefusion's ... menu, choose Start Server, then Authenticate.",
			skillsAgent: "github-copilot",
			skillsDir: join(env.home, ".copilot", "skills"),
			manual: `~/.copilot/mcp-config.json: { "mcpServers": { "${SERVER_NAME}": { "type": "http", "url": "${url}", "tools": ["*"] } } }`,
		},
		{
			id: "windsurf",
			name: "Windsurf",
			detect: () => existsSync(join(env.home, ".codeium", "windsurf")),
			configure: (options) => configureWindsurf(env, url, options),
			signIn: "In Windsurf, press refresh in Cascade's MCP servers, then sign in to spritefusion when asked.",
			skillsAgent: "windsurf",
			skillsDir: join(env.home, ".codeium", "windsurf", "skills"),
			manual: `~/.config/devin/mcp_config.json: { "mcpServers": { "${SERVER_NAME}": { "url": "${url}" } } }`,
		},
		{
			id: "gemini",
			name: "Gemini CLI",
			detect: () => !!which(env, "gemini") || existsSync(join(env.home, ".gemini", "settings.json")),
			configure: ({ dryRun }) => addJsonEntry(join(env.home, ".gemini", "settings.json"), ["mcpServers", SERVER_NAME], { httpUrl: url }, { dryRun }),
			signIn: `In Gemini CLI, run /mcp auth ${SERVER_NAME}.`,
			skillsAgent: "gemini-cli",
			skillsDir: join(env.home, ".gemini", "skills"),
			manual: `~/.gemini/settings.json: { "mcpServers": { "${SERVER_NAME}": { "httpUrl": "${url}" } } }`,
		},
		{
			id: "opencode",
			name: "OpenCode",
			detect: () => !!which(env, "opencode") || existsSync(join(env.xdgConfig, "opencode")),
			configure: (options) => configureOpenCode(env, url, options),
			signIn: `Run: opencode mcp auth ${SERVER_NAME}`,
			skillsAgent: "opencode",
			skillsDir: join(env.xdgConfig, "opencode", "skills"),
			manual: `~/.config/opencode/opencode.json: { "mcp": { "${SERVER_NAME}": { "type": "remote", "url": "${url}", "enabled": true } } }`,
		},
	];
}

// Apps connected from their own settings: the setup only explains how.
export function apps(env, url) {
	const installed = (macApp, windowsDir) =>
		env.platform === "darwin" ? existsSync(join("/Applications", macApp)) || existsSync(join(env.home, "Applications", macApp))
		: env.platform === "win32" ? existsSync(join(env.appData, windowsDir))
		: false;
	return [
		{
			name: "Claude",
			detect: () => installed("Claude.app", "Claude"),
			howTo: `In Claude's connector settings, add a custom connector with ${url}, then sign in to Sprite Fusion when prompted.`,
		},
		{
			name: "ChatGPT",
			detect: () => installed("ChatGPT.app", "ChatGPT"),
			howTo: `On chatgpt.com/plugins, select +, then Add custom MCP server: enter ${url}, choose OAuth, select Create as a plugin, and sign in.`,
		},
	];
}
