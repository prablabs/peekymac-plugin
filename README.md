# PeekyMac plugin for Claude and Codex

This repository was called `peekymac-claude`. Old links and installs keep working; the plugin and marketplace names are unchanged.

Ask Claude or Codex about your AI limits, your coding agent sessions, your Mac's security and more. This plugin gives Claude or Codex a small, local, read-only MCP server that reads what the [PeekyMac](https://peekymac.app) menu bar app already shows on your Mac.

## Tools

- **get_limits**: your Claude Code, Codex and other AI tool limits: percent left, reset times and pace.
- **list_sessions**: Claude Code and Codex sessions and whether they need you, are working, idle or ended.
- **can_i_start**: whether there is room to start a large task now, and when the tightest limit resets.
- **session_details**: what a waiting session is asking (the command, file or question on its approval card).
- **security_check**: PeekyMac Auto Watch findings, such as new startup items, unsigned programs and sharing switched on.
- **whats_keeping_awake**: the apps keeping your Mac or its screen awake, and why.
- **usage_today**: today's tokens, requests and cost per tool, and the sessions that used the most.

Try asking: "How much of my Claude Code limit is left?", "Is any session waiting for me, and what does it want?", "Can I start a big refactor with Codex now?", "Did anything new start running on my Mac?", "Why won't my Mac sleep?"

## Install

1. Install PeekyMac 3.0.12 or later from https://peekymac.app (or `brew install --cask prablabs/tap/peekymac`) and keep it running.
2. In Claude Code: `/plugin marketplace add prablabs/peekymac-plugin`, then `/plugin install peekymac@peekymac-claude`.

For Claude Desktop, download the extension from https://peekymac.app/help/ai-agents#agents-claude-extension and open it.

### Codex

In the Codex CLI or the ChatGPT desktop app:

```sh
codex plugin marketplace add prablabs/peekymac-plugin
codex plugin add peekymac@peekymac
```

Or open Plugins (`/plugins` in the CLI), choose the PeekyMac marketplace and install PeekyMac. Restart the ChatGPT desktop app after installing.

The Codex IDE extension does not load plugins. Add the server to `~/.codex/config.toml` instead, with the path to this repository's `server/index.js`:

```toml
[mcp_servers.peekymac]
command = "node"
args = ["/path/to/peekymac-plugin/server/index.js"]
```

or run `codex mcp add peekymac -- node /path/to/peekymac-plugin/server/index.js`.

## Privacy

Read-only and local. The server reads two files PeekyMac keeps in `~/Library/Application Support/Peeky/`:

- `status.tsv`: your limits and session list.
- `claude.json`: only the groups you turn on in PeekyMac's agent hub, Settings > Share with Claude. "What a waiting session is asking" is on by default; security findings, what keeps the Mac awake and today's usage are off until you turn them on. Full file paths are off by default too.

It never writes files, runs programs or connects to the network. Answers you ask for are sent to Claude or Codex like anything else in your conversation. PeekyMac's privacy policy: https://peekymac.app/privacy

## Requirements

macOS and Node.js 18 or later. Tests: `node test/run.js`.

## License

MIT
