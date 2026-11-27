// Node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, platform } from "node:os";
import { delimiter, join } from "node:path";

// The machine the setup runs on. Tests pass their own, with a temporary home.
export function systemEnv() {
	const home = homedir();
	return {
		home,
		platform: platform(),
		appData: process.env.APPDATA ?? join(home, "AppData", "Roaming"),
		xdgConfig: process.env.XDG_CONFIG_HOME ?? join(home, ".config"),
		claudeConfigDir: process.env.CLAUDE_CONFIG_DIR,
		copilotHome: process.env.COPILOT_HOME,
		path: (process.env.PATH ?? "").split(delimiter).filter(Boolean),
	};
}

// The full path of a command on PATH, or null.
export function which(env, name) {
	const extensions = env.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
	for (const dir of env.path) {
		for (const extension of extensions) {
			const candidate = join(dir, name + extension);
			if (existsSync(candidate)) return candidate;
		}
	}
	return null;
}

// Windows runs .cmd files through the shell, so each argument is quoted for it.
function quoteForCmd(arg) {
	return /^[\w@.\/:=,+-]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '""')}"`;
}

// Runs a command without a shell (except .cmd files on Windows). interactive hands it the terminal.
export function run(env, command, args, { interactive = false } = {}) {
	const viaShell = env.platform === "win32" && /\.(cmd|bat)$/i.test(command);
	const result = spawnSync(viaShell ? quoteForCmd(command) : command, viaShell ? args.map(quoteForCmd) : args, {
		stdio: interactive ? "inherit" : "pipe",
		encoding: "utf8",
		shell: viaShell,
		timeout: interactive ? undefined : 60_000,
	});
	return {
		ok: result.status === 0,
		stdout: result.stdout ?? "",
		stderr: (result.stderr ?? "") || (result.error ? result.error.message : ""),
	};
}
