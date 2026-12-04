/**
 * Finance MCP server - ONLINE (Streamable HTTP) version, for Claude custom connectors (phone / web / desktop).
 *
 * Security: every request must carry MCP_SECRET, either
 *   - as a header:  Authorization: Bearer <MCP_SECRET>   (preferred), or
 *   - inside the URL: /mcp/<MCP_SECRET>                  (the URL itself is then the password - keep it private)
 */
import crypto from 'node:crypto';
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer } from './tools.js';
import { API } from './api.js';

const SECRET = process.env.MCP_SECRET;
if (!SECRET || SECRET.length < 32) {
  console.error('MCP_SECRET is missing or too short (need 32+ characters).');
  process.exit(1);
}

const safeEqual = (a, b) => {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};

function requireSecret(req, res, next) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  const supplied = bearer || req.params.secret || '';
  if (!supplied || !safeEqual(supplied, SECRET)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true }));

// Stateless: a fresh server + transport per request (works fine on a free, sleeping host).
app.post(['/mcp', '/mcp/:secret'], requireSecret, async (req, res) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error('MCP request failed:', e.message);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
  }
});

const notAllowed = (req, res) =>
  res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
app.get(['/mcp', '/mcp/:secret'], notAllowed);
app.delete(['/mcp', '/mcp/:secret'], notAllowed);

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.error(`finance MCP (http) listening on ${port}. API: ${API}`);
  // Wake the free backend at the same time as this service, so the first tool call is faster.
  fetch(API + '/health').catch(() => {});
});
