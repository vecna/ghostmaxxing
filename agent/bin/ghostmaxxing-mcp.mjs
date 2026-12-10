#!/usr/bin/env node
/**
 * Entry point of the Ghostmaxxing MCP server. It talks MCP on stdin and
 * stdout. An MCP client (Claude Desktop, Claude Code, another agent) starts
 * this file as a child process. Do not write to stdout here: stdout carries
 * the protocol. Use stderr for messages.
 */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer, VERSION } from '../src/server.mjs';

const arg = process.argv[2];
if (arg === '--version' || arg === '-v') {
   process.stderr.write(`ghostmaxxing-mcp ${VERSION}\n`);
   process.exit(0);
}
if (arg === '--help' || arg === '-h') {
   process.stderr.write([
      `ghostmaxxing-mcp ${VERSION}`,
      '',
      'MCP server for Ghostmaxxing. An MCP client starts it; a person does not use it directly.',
      '',
      'Environment variables:',
      '  GHOSTMAXXING_FUZZER_URL   Ghostyle Fuzzer on this computer. Default: http://127.0.0.1:11111',
      '  GHOSTMAXXING_API_URL      Public Ghostmaxxing server. Default: https://ghostmaxxing.vecna.eu',
      '  GHOSTMAXXING_VIDEO_DIR    If set, accept videos from this folder only.',
      '  GHOSTMAXXING_OUTPUT_DIR   Folder for saved Ghostyles. Default: ~/ghostmaxxing-ghostyles',
      '',
      'Documentation: agent/README.md in https://github.com/vecna/ghostmaxxing',
      '',
   ].join('\n'));
   process.exit(0);
}

serveStdio(() => createServer());
process.stderr.write(`ghostmaxxing-mcp ${VERSION} ready on stdio\n`);
