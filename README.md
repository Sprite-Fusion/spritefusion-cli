# spritefusion

Connect your AI agents to [Sprite Fusion](https://www.spritefusion.com/pixel-art-generator) in one command, then ask for game-ready pixel art: sprites at exact sizes, edits, style matching, 8 directions, animations, palettes, normal maps, and pixel art VFX, saved into your game project.

```bash
npx spritefusion setup
```

<p>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/quick-start"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/sprites.png" width="724" height="445" alt="Sprites at exact sizes"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/edit-your-pixel-art"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/edits.png" width="360" height="220" alt="Edits"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/generate-pixel-art-with-style-consistency"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/style.png" width="360" height="220" alt="Style matching"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/generate-8-directions-for-your-pixel-art"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/directions.png" width="360" height="220" alt="8 directions"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/animation-tips"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/animations.webp" width="360" height="220" alt="Animations"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/color-palettes"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/palettes.png" width="360" height="220" alt="Palettes"></a>
<a href="https://www.spritefusion.com/docs/pixel-art-generator/generate-normal-maps"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/normal-maps.webp" width="360" height="220" alt="Normal maps"></a>
<a href="https://www.spritefusion.com/pixel-art-vfx"><img src="https://raw.githubusercontent.com/Sprite-Fusion/spritefusion-cli/main/.github/assets/vfx.webp" width="724" height="380" alt="Pixel art VFX"></a>
</p>

The setup:

1. Finds the agents on your machine: Claude Code, Codex, Cursor, VS Code and Copilot CLI, Windsurf, Gemini CLI, and OpenCode.
2. Adds the Sprite Fusion MCP server to each one you choose.
3. Adds the [Sprite Fusion skills](https://github.com/Sprite-Fusion/spritefusion-skills), which give your agent Sprite Fusion's guides for sprites, animations, palettes, normal maps, and VFX.
4. Tells you how to sign in from each agent.

You sign in to Sprite Fusion in your browser, from your agent: no API key is needed, and the setup never asks for or stores one.

Then ask your agent:

```text
Make a 32 pixel brass dungeon key and save it in assets/sprites.
```

## Options

```text
npx spritefusion [setup]   Connect your agents and add the skills
npx spritefusion skills    Add or update the skills only

-y, --yes                  Set up every agent found, without questions
-c, --client <ids>         Only these agents, comma-separated:
                           claude-code, codex, cursor, vscode, windsurf, gemini, opencode
    --no-skills            Don't add the skills
    --dry-run              Show what would change, change nothing
```

## What it changes

| Agent | How the server is added |
| --- | --- |
| Claude Code | `claude mcp add --transport http --scope user spritefusion https://www.spritefusion.com/mcp` |
| Codex | `codex mcp add spritefusion --url https://www.spritefusion.com/mcp`, or `~/.codex/config.toml` without the Codex CLI |
| Cursor | `~/.cursor/mcp.json` |
| VS Code and Copilot CLI | `~/.copilot/mcp-config.json`, unless your VS Code `mcp.json` already has it |
| Windsurf | `~/.config/devin/mcp_config.json` (`%APPDATA%\devin\mcp_config.json` on Windows) |
| Gemini CLI | `~/.gemini/settings.json` |
| OpenCode | `~/.config/opencode/opencode.json` |

- Agents that already have a `spritefusion` server are left as they are.
- A file is saved as `<file>.spritefusion-backup` before its first change.
- Files with comments, which can't be edited safely, are left unchanged: the setup prints what to add instead.
- Claude Code is skipped when the Sprite Fusion plugin already brings the server.
- The skills are added with the open source [skills CLI](https://skills.sh) (`npx skills add Sprite-Fusion/spritefusion-skills`).

For Claude, ChatGPT, and other clients, see [MCP Server](https://www.spritefusion.com/docs/pixel-art-generator/api/mcp).

## License

MIT
