#!/usr/bin/env node
/**
 * Finance MCP server - LOCAL (stdio) version, used by Claude Desktop via claude_desktop_config.json.
 * NOTE: never console.log() here - stdout is the MCP protocol channel. Use console.error().
 */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './tools.js';
import { API } from './api.js';

await createServer().connect(new StdioServerTransport());
console.error(`finance-manager MCP server (stdio) running. API: ${API}`);
