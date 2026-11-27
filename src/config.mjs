// Node
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// Variables
const BACKUP_SUFFIX = ".spritefusion-backup";

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

// Keeps one copy of a file as it was before Sprite Fusion first changed it.
function backup(file) {
	if (existsSync(file) && !existsSync(file + BACKUP_SUFFIX)) copyFileSync(file, file + BACKUP_SUFFIX);
}

// Adds `value` at `keyPath` in a JSON config file, creating the file when missing.
// An existing entry is left as it is: the user may have set it up their own way.
// A file that isn't plain JSON (comments, trailing commas) is never rewritten.
export function addJsonEntry(file, keyPath, value, { dryRun = false, newFile = {} } = {}) {
	let doc = structuredClone(newFile);
	const exists = existsSync(file);
	if (exists) {
		const text = readFileSync(file, "utf8");
		if (text.trim()) {
			try {
				doc = JSON.parse(text);
			} catch {
				return { status: "manual", reason: `${file} isn't plain JSON, so it was left unchanged` };
			}
			if (!isObject(doc)) return { status: "manual", reason: `${file} isn't a JSON object, so it was left unchanged` };
		}
	}

	let node = doc;
	for (const key of keyPath.slice(0, -1)) {
		node[key] ??= {};
		if (!isObject(node[key])) return { status: "manual", reason: `"${key}" in ${file} isn't an object, so it was left unchanged` };
		node = node[key];
	}
	const last = keyPath[keyPath.length - 1];
	if (node[last] !== undefined) return { status: "exists", file };

	node[last] = value;
	if (!dryRun) {
		mkdirSync(dirname(file), { recursive: true });
		backup(file);
		writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
	}
	return { status: "added", file };
}

// Whether a TOML file declares the table [<name>], such as [mcp_servers.spritefusion].
export function hasTomlTable(file, name) {
	if (!existsSync(file)) return false;
	const [prefix, key] = name.split(".");
	const pattern = new RegExp(`^\\s*\\[\\s*${prefix}\\s*\\.\\s*(?:${key}|"${key}")\\s*\\]`, "m");
	return pattern.test(readFileSync(file, "utf8"));
}

// Appends a TOML table to a file, creating it when missing.
export function appendTomlTable(file, name, entries, { dryRun = false } = {}) {
	const lines = [`[${name}]`, ...Object.entries(entries).map(([key, value]) => `${key} = ${JSON.stringify(value)}`)];
	if (!dryRun) {
		mkdirSync(dirname(file), { recursive: true });
		backup(file);
		const text = existsSync(file) ? readFileSync(file, "utf8") : "";
		const separator = !text ? "" : text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
		appendFileSync(file, separator + lines.join("\n") + "\n");
	}
	return { status: "added", file };
}

// Reads a JSON file, or returns null when it's missing or unreadable.
export function readJson(file) {
	try {
		return JSON.parse(readFileSync(file, "utf8"));
	} catch {
		return null;
	}
}
