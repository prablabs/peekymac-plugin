'use strict';
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { spawnSync } = require('child_process');
const { readStatus, callTool, TOOLS, sharedGroup } = require('../server/index.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peeky-mcp-'));
const file = path.join(tmp, 'status.tsv'); const now = 1797400000;
fs.writeFileSync(file, `generated\t${now}\nlimit\tclaude\tClaude Code\t5-hour\t85.0\t${now + 3600}\trunning out\t2\t${now + 1800}\nlimit\tclaude\tClaude Code\tWeekly\t30.0\t${now + 86400}\ton track\t0\t-\nlimit\tcodex\tCodex\tWeekly\t10.0\t-\ton track\t0\t-\nsession\tclaude\tneeds you\t${now}\tFix login\nsession\tcodex\tworking\t${now}\tRefactor\tparser\nsession\tclaude\tended\t${now}\tOld\n`);
const s = readStatus(file, now + 60);
assert.equal(s.limits.length, 3); assert.equal(s.limits[0].left_percent, 15); assert.equal(s.limits[2].resets_at, null);
assert.equal(s.sessions[1].title, 'Refactor parser', 'tabs inside titles kept');
assert.ok(!s.note, 'fresh file has no stale note');
assert.ok(readStatus(file, now + 3600).note.includes('60 minutes'), 'stale note');
assert.ok(readStatus(path.join(tmp, 'missing.tsv')).problem.includes('peekymac.app'), 'missing file');
let r = JSON.parse(callTool('list_sessions', {}, s)); assert.equal(r.needs_you, 1); assert.equal(r.sessions.length, 2);
r = JSON.parse(callTool('get_limits', { tool: 'codex' }, s)); assert.equal(r.limits.length, 1);
r = JSON.parse(callTool('can_i_start', {}, s)); assert.equal(r.answer, 'wait'); assert.ok(r.tightest_limit.includes('5-hour'));
r = JSON.parse(callTool('can_i_start', { tool: 'codex' }, s)); assert.equal(r.answer, 'yes');
r = JSON.parse(callTool('can_i_start', { tool: 'cursor' }, s)); assert.equal(r.answer, 'unknown');
assert.ok(TOOLS.every((t) => t.annotations.readOnlyHint === true && t.annotations.openWorldHint === false && t.title));

// Shared groups (claude.json)
const fresh = Math.floor(Date.now() / 1000);
const shared = { generated: fresh, version: 1, shared: { waiting: true, security: true, keepAwake: false, usage: false, paths: false },
  waiting: [{ agent: 'Claude Code', tool: 'Bash', asks: 'npm run deploy', project: 'api' }],
  security: { autoWatchOn: true, itemsWatched: 120, worthALook: [{ kind: 'Startup item', name: 'com.example.agent', reasons: ['Unsigned program'] }], handled: 2 } };
r = JSON.parse(callTool('session_details', {}, s, shared)); assert.equal(r.waiting[0].asks, 'npm run deploy');
r = JSON.parse(callTool('security_check', {}, s, shared)); assert.equal(r.security.worthALook.length, 1);
assert.ok(callTool('whats_keeping_awake', {}, s, shared).includes('Share with Claude'), 'off group explains how to turn it on');
assert.ok(callTool('usage_today', {}, s, null).includes('3.0.12'), 'no claude.json asks for an update');
r = JSON.parse(callTool('session_details', {}, s, { ...shared, waiting: [] })); assert.equal(r.answer, 'No session is waiting for you.');
assert.equal(TOOLS.length, 7);
// Real stdio round trip against the live status file.
const input = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
  { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'can_i_start', arguments: {} } },
  { jsonrpc: '2.0', id: 4, method: 'nope' },
].map((m) => JSON.stringify(m)).join('\n') + '\n';
const out = spawnSync('node', [path.join(__dirname, '..', 'server', 'index.js')], { input, encoding: 'utf8' });
const replies = out.stdout.trim().split('\n').map((l) => JSON.parse(l));
assert.equal(replies.length, 4, 'no reply to the notification');
assert.equal(replies[0].result.serverInfo.name, 'peekymac');
assert.equal(replies[1].result.tools.length, 7);
assert.ok(replies[2].result.content[0].text.length > 0);
assert.equal(replies[3].error.code, -32601);
console.log('PeekyMac extension: all passed');
console.log('live can_i_start:', replies[2].result.content[0].text.replace(/\s+/g, ' ').slice(0, 220));
