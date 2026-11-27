// Node
import { readFileSync } from "node:fs";

// Utils
import { setup, setupSkills } from "./setup.mjs";
import { systemEnv } from "./system.mjs";
import { terminalIo } from "./ui.mjs";

// Variables
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const HELP = `Sprite Fusion: game-ready pixel art from your AI agent.

Usage
  npx spritefusion [setup]   Connect your agents to Sprite Fusion and add the skills
  npx spritefusion skills    Add or update the skills only

Options
  -y, --yes                  Set up every agent found, without questions
  -c, --client <ids>         Only these agents, comma-separated:
                             claude-code, codex, cursor, vscode, windsurf, gemini, opencode
      --no-skills            Don't add the skills
      --dry-run              Show what would change, change nothing
  -h, --help                 Show this help
  -v, --version              Show the version

You sign in to Sprite Fusion in your browser, from your agent: no API key is needed.
Docs: https://www.spritefusion.com/docs/ai-agents`;

export function parseArgs(argv) {
	const options = { command: "setup", yes: false, dryRun: false, skills: true, clientIds: [] };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "setup" || arg === "skills") options.command = arg;
		else if (arg === "-y" || arg === "--yes") options.yes = true;
		else if (arg === "--dry-run") options.dryRun = true;
		else if (arg === "--no-skills") options.skills = false;
		else if (arg === "-h" || arg === "--help") options.command = "help";
		else if (arg === "-v" || arg === "--version") options.command = "version";
		else if (arg === "-c" || arg === "--client" || arg.startsWith("--client=")) {
			const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
			if (!value) return { error: `${arg} needs a value, such as --client claude-code,codex` };
			options.clientIds.push(...value.split(",").map((id) => id.trim()).filter(Boolean));
		} else return { error: `Unknown option: ${arg}` };
	}
	return options;
}

export async function main(argv, env = systemEnv(), io = terminalIo()) {
	const options = parseArgs(argv);
	if (options.error) {
		io.log(options.error);
		io.log("Run npx spritefusion --help for the options.");
		return 1;
	}
	if (options.command === "help") return io.log(HELP), 0;
	if (options.command === "version") return io.log(version), 0;
	if (options.command === "skills") return setupSkills(env, io, options);
	return setup(env, io, options);
}
