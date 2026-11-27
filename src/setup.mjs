// Utils
import { apps, clients } from "./clients.mjs";
import { installSkills } from "./skills.mjs";
import { run, which } from "./system.mjs";
import { confirm, style } from "./ui.mjs";

// Variables
export const MCP_URL = process.env.SPRITEFUSION_MCP_URL ?? "https://www.spritefusion.com/mcp";
const DOCS_URL = "https://www.spritefusion.com/docs/pixel-art-generator/api/mcp";
const MARK = { added: style.green("✔"), exists: style.green("✔"), manual: style.yellow("!"), failed: style.red("✘"), skipped: style.dim("-") };

// The agents to set up: the ones asked for with --client, otherwise the ones found on this machine.
function pickTargets(all, requested) {
	if (!requested.length) return { targets: all.filter((client) => client.detect()) };
	const unknown = requested.filter((id) => !all.some((client) => client.id === id));
	if (unknown.length) return { error: `Unknown client: ${unknown.join(", ")}. Choose from: ${all.map((client) => client.id).join(", ")}.` };
	return { targets: all.filter((client) => requested.includes(client.id)) };
}

// Lets the user keep all the agents found, or pick some by number.
async function chooseTargets(io, targets) {
	targets.forEach((client, i) => io.log(`  ${style.dim(`${i + 1}.`)} ${client.name}`));
	const answer = await io.ask(`Connect Sprite Fusion to ${targets.length > 1 ? "all of them" : "it"}? ${style.dim("[Y/n, or numbers like 1,3]")} `);
	if (answer === "" || /^y(es)?$/i.test(answer)) return targets;
	if (/^no?$/i.test(answer)) return [];
	const picked = answer.split(/[\s,]+/).map(Number).filter((n) => n >= 1 && n <= targets.length);
	return [...new Set(picked)].map((n) => targets[n - 1]);
}

function describe(client, result, dryRun) {
	if (result.status === "added" && dryRun) return `${client.name}: would ${result.command ? `run ${result.command}` : `add it to ${result.file}`}`;
	if (result.status === "added") return `${client.name}: ${result.file ? `added to ${result.file}` : "added"}`;
	if (result.status === "exists") return `${client.name}: already connected${result.note ? ` ${result.note}` : ""}`;
	if (result.status === "manual") return `${client.name}: ${result.reason}. Add it yourself:\n      ${result.manual}`;
	return `${client.name}: ${result.reason ?? "failed"}. Add it yourself:\n      ${result.manual}`;
}

// `spritefusion setup`: connects the agents to the Sprite Fusion MCP server, adds the skills, and says how to sign in.
export async function setup(env, io, options) {
	const { yes = false, dryRun = false, skills = true, clientIds = [] } = options;
	const interactive = io.interactive && !yes && !dryRun;
	io.log(style.bold("Sprite Fusion setup"));
	io.log(style.dim(`Server: ${MCP_URL}. You sign in in your browser: no API key is needed.`));
	io.log();

	const picked = pickTargets(clients(env, MCP_URL), clientIds);
	if (picked.error) {
		io.log(style.red(picked.error));
		return 1;
	}
	let targets = picked.targets;
	if (!targets.length) {
		io.log("No supported agent found on this machine (Claude Code, Codex, Cursor, VS Code, Copilot CLI, Windsurf, Gemini CLI, OpenCode).");
		io.log(`Connect yours with ${MCP_URL}: ${DOCS_URL}`);
		return 0;
	}

	io.log(`Found ${targets.map((client) => client.name).join(", ")}.`);
	if (interactive && !clientIds.length) targets = await chooseTargets(io, targets);
	if (!targets.length) return 0;
	io.log();

	// Connect each agent
	const results = targets.map((client) => {
		let result;
		try {
			result = client.configure({ dryRun });
		} catch (error) {
			result = { status: "failed", reason: error.message };
		}
		result = { ...result, manual: client.manual };
		io.log(`${MARK[result.status]} ${describe(client, result, dryRun)}`);
		return { client, result };
	});
	const connected = results.filter(({ result }) => result.status === "added" || result.status === "exists");

	// Add the skills
	const skillTargets = connected.filter(({ result }) => result.skills !== false).map(({ client }) => client);
	if (skills && skillTargets.length) {
		io.log();
		const wanted = !interactive || (await confirm(io, "Add the Sprite Fusion skills? They give your agent Sprite Fusion's guides for sprites, animations, palettes, normal maps, and VFX."));
		if (wanted) {
			const installed = await installSkills(env, skillTargets, { dryRun, log: (line) => io.log(style.dim(line)) });
			if (installed.status === "added") io.log(`${MARK.added} Skills: ${installed.command ? `would run ${installed.command}` : `added for ${skillTargets.map((client) => client.name).join(", ")}`}`);
			else io.log(`${MARK.failed} Skills: ${installed.reason}. Add them yourself: npx skills add Sprite-Fusion/spritefusion-skills`);
		}
	}

	if (dryRun) {
		io.log();
		io.log(style.dim("Dry run: nothing was changed."));
		return 0;
	}

	// Sign in
	if (connected.length) {
		io.log();
		io.log(style.bold("Sign in to Sprite Fusion"));
		for (const { client } of connected) {
			if (client.login && interactive && (await confirm(io, `Sign in to Sprite Fusion in ${client.name} now?`))) {
				const loggedIn = run(env, which(env, client.login.command), client.login.args, { interactive: true });
				if (loggedIn.ok) continue;
			}
			io.log(`  ${client.name}: ${client.signIn}`);
		}
	}

	const otherApps = apps(env, MCP_URL).filter((app) => app.detect());
	if (otherApps.length) {
		io.log();
		io.log(style.bold("Also on this machine"));
		for (const app of otherApps) io.log(`  ${app.name}: ${app.howTo}`);
	}

	io.log();
	io.log(`Then ask your agent: ${style.cyan('"Make a 32 pixel brass dungeon key and save it in assets/sprites."')}`);
	io.log(style.dim(`Docs: ${DOCS_URL}`));
	return results.every(({ result }) => result.status === "failed") ? 1 : 0;
}

// `spritefusion skills`: adds or updates the skills only.
export async function setupSkills(env, io, { dryRun = false, clientIds = [] } = {}) {
	const picked = pickTargets(clients(env, MCP_URL), clientIds);
	if (picked.error) {
		io.log(style.red(picked.error));
		return 1;
	}
	if (!picked.targets.length) {
		io.log("No supported agent found on this machine. Add the skills with: npx skills add Sprite-Fusion/spritefusion-skills");
		return 0;
	}
	const installed = await installSkills(env, picked.targets, { dryRun, log: (line) => io.log(style.dim(line)) });
	if (installed.status !== "added") {
		io.log(`${MARK.failed} Skills: ${installed.reason}. Add them yourself: npx skills add Sprite-Fusion/spritefusion-skills`);
		return 1;
	}
	io.log(`${MARK.added} Skills: ${installed.command ? `would run ${installed.command}` : `added for ${picked.targets.map((client) => client.name).join(", ")}`}`);
	return 0;
}
