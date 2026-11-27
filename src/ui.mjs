// Node
import { createInterface } from "node:readline/promises";

// Variables
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
export const style = { bold: paint(1), dim: paint(2), red: paint(31), green: paint(32), yellow: paint(33), cyan: paint(36) };

// Terminal input and output. Tests pass their own, which records lines and answers prompts.
export function terminalIo({ input = process.stdin, output = process.stdout } = {}) {
	return {
		interactive: Boolean(input.isTTY && output.isTTY),
		log: (line = "") => output.write(line + "\n"),
		async ask(question) {
			const prompt = createInterface({ input, output });
			try {
				return (await prompt.question(question)).trim();
			} finally {
				prompt.close();
			}
		},
	};
}

// A yes/no question where Enter means yes.
export async function confirm(io, question) {
	const answer = (await io.ask(`${question} ${style.dim("[Y/n]")} `)).toLowerCase();
	return answer === "" || answer === "y" || answer === "yes";
}
