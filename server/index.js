#!/usr/bin/env node
// PeekyMac for Claude: a local, read-only MCP server (stdio, no dependencies).
// It reads ~/Library/Application Support/Peeky/status.tsv, the file the PeekyMac app keeps up to date,
// and nothing else. It never writes files, runs programs or goes online.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const VERSION = '1.1.0';
const STATUS = path.join(os.homedir(), 'Library', 'Application Support', 'Peeky', 'status.tsv');
const SHARED = path.join(os.homedir(), 'Library', 'Application Support', 'Peeky', 'claude.json');
const STALE_SECONDS = 15 * 60;

// What PeekyMac shares beyond limits and sessions: one group per switch in PeekyMac's hub Settings > Share with Claude.
function readShared(file = SHARED) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

const GROUP_NAMES = {
  waiting: 'What a waiting session is asking', security: 'Security: Auto Watch findings',
  keepAwake: "What's keeping the Mac awake", usage: "Today's usage by tool and session",
};

function sharedGroup(group, shared = readShared()) {
  if (!shared) return { problem: 'PeekyMac 3.0.12 or later shares this. Update PeekyMac (https://peekymac.app), then try again.' };
  if (!shared.shared || !shared.shared[group] || shared[group] === undefined) {
    return { problem: `This is off in PeekyMac. To share it, open PeekyMac's agent hub > Settings > Share with Claude and turn on "${GROUP_NAMES[group]}".` };
  }
  return { data: shared[group], generated: shared.generated };
}

// ---- reading the status file ----

function readStatus(file = STATUS, now = Date.now() / 1000) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch {
    return { problem: 'PeekyMac is not running or not installed on this Mac. Get it at https://peekymac.app.' };
  }
  const out = { generated: null, locked: null, limits: [], sessions: [] };
  for (const line of text.split('\n')) {
    const f = line.split('\t');
    if (f[0] === 'generated') out.generated = Number(f[1]) || null;
    else if (f[0] === 'locked') out.locked = f[1] || 'PeekyMac is not activated';
    else if (f[0] === 'limit' && f.length >= 9) {
      out.limits.push({
        provider: f[1], tool: f[2], window: f[3], used_percent: Number(f[4]),
        left_percent: Math.max(0, Math.round((100 - Number(f[4])) * 10) / 10),
        resets_at: epoch(f[5]), status: f[6], runs_out_at: epoch(f[8]),
      });
    } else if (f[0] === 'session' && f.length >= 5) {
      out.sessions.push({ tool: f[1], state: f[2], since: epoch(f[3]), title: f.slice(4).join(' ') });
    }
  }
  if (out.generated && now - out.generated > STALE_SECONDS) {
    out.note = `PeekyMac last updated this ${Math.round((now - out.generated) / 60)} minutes ago; it may not be running.`;
  }
  return out;
}

function epoch(v) {
  const n = Number(v);
  return v && v !== '-' && Number.isFinite(n) ? new Date(n * 1000).toISOString() : null;
}

// ---- tools ----

const TOOLS = [
  {
    name: 'get_limits',
    title: 'Get AI usage limits',
    description: 'Your Claude Code, Codex and other AI tool usage limits as PeekyMac sees them on this Mac: percent used and left in each window (5-hour, weekly and so on), when each resets, and whether you are on track, burning fast or running out.',
    inputSchema: { type: 'object', properties: { tool: { type: 'string', description: 'Optional: only this tool, e.g. "claude" or "codex".' } } },
    annotations: { title: 'Get AI usage limits', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'list_sessions',
    title: 'List coding agent sessions',
    description: 'Claude Code and Codex sessions on this Mac and their state: needs you (waiting for an answer), working, idle or ended, with their titles.',
    inputSchema: { type: 'object', properties: { include_ended: { type: 'boolean', description: 'Also list recently ended sessions. Default false.' } } },
    annotations: { title: 'List coding agent sessions', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'can_i_start',
    title: 'Check room for a big task',
    description: 'Whether there is enough limit left to start a large task now with a tool (default Claude Code), and if not, when the tightest limit resets.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'The tool, e.g. "claude" or "codex". Default "claude".' },
        needed_percent: { type: 'number', description: 'How much of the limit the task needs, in percent. Default 20.' },
      },
    },
    annotations: { title: 'Check room for a big task', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'session_details',
    title: 'What waiting sessions are asking',
    description: 'For coding agent sessions waiting on you: which agent, what it wants to run or change (the command, file or question on its approval card), and why. Read-only: it cannot answer or approve anything.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'What waiting sessions are asking', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'security_check',
    title: 'Mac security check',
    description: "PeekyMac Auto Watch's findings on this Mac: new or changed startup items, scheduled jobs, profiles and apps, unsigned or oddly placed programs, sharing switched on, protections off, old backups, with PeekyMac's reasons. Read-only advice; it changes nothing.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Mac security check', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'whats_keeping_awake',
    title: "What's keeping the Mac awake",
    description: 'The apps and processes currently preventing this Mac (or its screen) from sleeping, and why.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: "What's keeping the Mac awake", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'usage_today',
    title: "Today's AI usage",
    description: "Today's tokens, requests and cost per AI coding tool, and which sessions used the most of the current limit window.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: "Today's AI usage", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

function callTool(name, args = {}, status = readStatus(), shared) {
  const groups = { session_details: 'waiting', security_check: 'security', whats_keeping_awake: 'keepAwake', usage_today: 'usage' };
  if (groups[name]) {
    const r = sharedGroup(groups[name], shared === undefined ? readShared() : shared);
    if (r.problem) return r.problem;
    const notes = [];
    if (r.generated && Date.now() / 1000 - r.generated > STALE_SECONDS) notes.push('PeekyMac last updated this a while ago; it may not be running.');
    if (name === 'session_details' && Array.isArray(r.data) && !r.data.length) return JSON.stringify({ notes, waiting: [], answer: 'No session is waiting for you.' }, null, 2);
    return JSON.stringify({ notes, [groups[name]]: r.data }, null, 2);
  }
  if (status.problem) return status.problem;
  const head = [];
  if (status.locked) head.push(`Note: ${status.locked}.`);
  if (status.note) head.push(`Note: ${status.note}`);
  if (name === 'get_limits') {
    const want = (args.tool || '').toLowerCase();
    const limits = status.limits.filter((l) => !want || l.provider === want || l.tool.toLowerCase().includes(want));
    return JSON.stringify({ notes: head, limits }, null, 2);
  }
  if (name === 'list_sessions') {
    const sessions = status.sessions.filter((s) => args.include_ended || s.state !== 'ended');
    const needs = sessions.filter((s) => s.state === 'needs you').length;
    return JSON.stringify({ notes: head, needs_you: needs, sessions }, null, 2);
  }
  if (name === 'can_i_start') {
    const tool = (args.tool || 'claude').toLowerCase();
    const needed = Number.isFinite(Number(args.needed_percent)) ? Number(args.needed_percent) : 20;
    const limits = status.limits.filter((l) => l.provider === tool || l.tool.toLowerCase().includes(tool));
    if (!limits.length) return JSON.stringify({ notes: head, answer: 'unknown', reason: `PeekyMac has no limits for "${tool}". Connect it in PeekyMac's AI limits.` }, null, 2);
    const tightest = limits.reduce((a, b) => (b.left_percent < a.left_percent ? b : a));
    const ok = tightest.left_percent >= needed && tightest.status !== 'out of usage';
    return JSON.stringify({
      notes: head,
      answer: ok ? 'yes' : 'wait',
      tightest_limit: `${tightest.tool} ${tightest.window}: ${tightest.left_percent}% left`,
      resets_at: tightest.resets_at,
      reason: ok ? `${tightest.left_percent}% left, ${needed}% needed.` : `Only ${tightest.left_percent}% left of the ${tightest.window} limit; it resets at ${tightest.resets_at || 'an unknown time'}.`,
    }, null, 2);
  }
  throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
}

// ---- MCP over stdio (JSON-RPC 2.0, one message per line) ----

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      protocolVersion: (params && params.protocolVersion) || '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'peekymac', title: 'PeekyMac', version: VERSION },
      instructions: 'Read-only view of the PeekyMac app on this Mac: AI usage limits and coding agent sessions.',
    };
  }
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') {
    const text = callTool(params && params.name, (params && params.arguments) || {});
    return { content: [{ type: 'text', text }] };
  }
  if (id === undefined) return undefined; // notification
  throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
}

function serve() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
      return;
    }
    if (msg.id === undefined) { try { handle(msg); } catch {} return; }
    try {
      const result = handle(msg);
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\n');
    } catch (e) {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: e.code || -32603, message: e.message } }) + '\n');
    }
  });
}

if (require.main === module) serve();
module.exports = { readStatus, readShared, sharedGroup, callTool, handle, TOOLS };
