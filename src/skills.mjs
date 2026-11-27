// Node
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Utils
import { run, which } from "./system.mjs";

// Variables
export const SKILLS_REPO = process.env.SPRITEFUSION_SKILLS_REPO ?? "Sprite-Fusion/spritefusion-skills";
// The skills of the repo, for the direct download when the skills CLI can't run.
export const SKILL_NAMES = [
	"spritefusion-pixel-art",
	"spritefusion-animation",
	"spritefusion-8-directions",
	"spritefusion-style-consistency",
	"spritefusion-palettes",
	"spritefusion-normal-maps",
	"spritefusion-pixel-vfx",
	"spritefusion-godot",
	"spritefusion-unity",
];

// The skills CLI's arguments: every skill, for these agents, globally, without prompts.
export function skillsAddArgs(agents, repo = SKILLS_REPO) {
	return ["-y", "skills", "add", repo, "--skill", "*", "-g", "-y", ...agents.flatMap((agent) => ["-a", agent])];
}

// Installs the skills with the skills CLI (npx skills add), or downloads them straight into each agent's skills folder.
export async function installSkills(env, targets, { dryRun = false, log = () => {} } = {}) {
	const agents = [...new Set(targets.map((target) => target.skillsAgent))];
	if (!agents.length) return { status: "skipped" };
	const args = skillsAddArgs(agents);
	if (dryRun) return { status: "added", command: `npx ${args.join(" ")}` };

	const npx = which(env, "npx");
	if (npx) {
		log(`Running npx ${args.join(" ")}`);
		const result = run(env, npx, args, { interactive: true });
		if (result.ok) return { status: "added", via: "skills" };
		log("The skills CLI didn't finish, so the skills are downloaded directly instead.");
	}
	return downloadSkills(targets);
}

async function downloadSkills(targets) {
	const branch = process.env.SPRITEFUSION_SKILLS_BRANCH ?? "main";
	const bodies = [];
	try {
		for (const name of SKILL_NAMES) {
			const response = await fetch(`https://raw.githubusercontent.com/${SKILLS_REPO}/${branch}/skills/${name}/SKILL.md`);
			if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
			bodies.push({ name, text: await response.text() });
		}
	} catch (error) {
		return { status: "failed", reason: `couldn't download the skills (${error.message})` };
	}
	const dirs = [...new Set(targets.map((target) => target.skillsDir))];
	for (const dir of dirs) {
		for (const { name, text } of bodies) {
			mkdirSync(join(dir, name), { recursive: true });
			writeFileSync(join(dir, name, "SKILL.md"), text);
		}
	}
	return { status: "added", via: "download", dirs };
}
