#!/usr/bin/env node
/**
 * Personal Finance Manager - MCP server (stdio).
 * It talks to the REST API, so the backend (server/) must be running.
 * NOTE: never console.log() here - stdout is the MCP protocol channel. Use console.error().
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const API = (process.env.API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

const EMAIL = process.env.FINANCE_EMAIL;
const PASSWORD = process.env.FINANCE_PASSWORD;
let token = null;

async function login() {
  if (!EMAIL || !PASSWORD) {
    throw new Error('Set FINANCE_EMAIL and FINANCE_PASSWORD in the MCP server "env" config.');
  }
  let res;
  try {
    res = await fetch(API + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
  } catch {
    throw new Error(`Cannot reach the finance API at ${API}. Is the backend running?`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Login failed: ${data?.error || res.status}`);
  token = data.token;
}

async function api(path, { method = 'GET', body } = {}, retry = true) {
  if (!token) await login();
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Cannot reach the finance API at ${API}. Is the backend running?`);
  }
  if (res.status === 401 && retry) {
    token = null; // token expired: log in again once
    return api(path, { method, body }, false);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || `API returned HTTP ${res.status}`);
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

const server = new McpServer({ name: 'finance-manager', version: '1.0.0' });

function tool(name, description, inputSchema, fn) {
  server.registerTool(name, { description, inputSchema }, async (args) => {
    try {
      const out = await fn(args);
      return { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out, null, 2) }] };
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: `Error: ${e.message}` }] };
    }
  });
}

const month = z.number().int().min(1).max(12).optional().describe('Month 1-12 (defaults to current month)');
const year = z.number().int().optional().describe('Year, e.g. 2026 (defaults to current year)');
const txType = z.enum(['income', 'expense']);

tool('list_categories', 'List all income and expense categories with their ids and transaction counts.',
  { type: txType.optional() },
  ({ type }) => api('/categories' + qs({ type })));

tool('add_transaction',
  'Record an income or expense. Use a category NAME (e.g. "Food"); call list_categories if unsure which exist.',
  {
    amount: z.number().positive(),
    type: txType,
    categoryName: z.string().describe('Category name, case-insensitive'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('YYYY-MM-DD, defaults to today'),
    notes: z.string().optional(),
  },
  async ({ amount, type, categoryName, date, notes }) => {
    const cats = await api('/categories' + qs({ type }));
    const cat = cats.find((c) => c.name.toLowerCase() === categoryName.toLowerCase());
    if (!cat) throw new Error(`No ${type} category "${categoryName}". Available: ${cats.map((c) => c.name).join(', ')}`);
    return api('/transactions', {
      method: 'POST',
      body: { amount, type, categoryId: cat.id, date: date ?? new Date().toISOString().slice(0, 10), notes },
    });
  });

tool('list_transactions', 'Search and filter transactions (newest first, paginated).',
  {
    type: txType.optional(),
    categoryId: z.number().int().optional(),
    from: z.string().optional().describe('YYYY-MM-DD'),
    to: z.string().optional().describe('YYYY-MM-DD'),
    search: z.string().optional().describe('Text to find in notes'),
    page: z.number().int().min(1).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  },
  (args) => api('/transactions' + qs(args)));

tool('delete_transaction', 'Delete a transaction by id.', { id: z.number().int() },
  async ({ id }) => { await api(`/transactions/${id}`, { method: 'DELETE' }); return `Deleted transaction ${id}`; });

tool('get_monthly_summary',
  'Income, expenses, net savings, savings rate, comparison with the previous month, top spending category and all-time balance.',
  { month, year },
  (a) => api('/reports/monthly' + qs(a)));

tool('get_category_breakdown', 'Amount per category for a month, with percentages.',
  { month, year, type: txType.optional().describe('Defaults to expense') },
  (a) => api('/reports/categories' + qs(a)));

tool('get_spending_trend', 'Income vs expenses for each of the last N months.',
  { months: z.number().int().min(1).max(24).optional().describe('Default 6') },
  (a) => api('/reports/trend' + qs(a)));

tool('get_budget_summary',
  'Budget vs actual spending per category for a month. status: green (<80%), orange (80-100%), red (over budget).',
  { month, year },
  (a) => api('/budgets/summary' + qs(a)));

tool('set_budget', 'Set (or update) the monthly budget for an expense category.',
  { categoryName: z.string(), amount: z.number().positive(), month, year },
  async ({ categoryName, amount, month, year }) => {
    const cats = await api('/categories?type=expense');
    const cat = cats.find((c) => c.name.toLowerCase() === categoryName.toLowerCase());
    if (!cat) throw new Error(`No expense category "${categoryName}". Available: ${cats.map((c) => c.name).join(', ')}`);
    return api('/budgets', { method: 'POST', body: { categoryId: cat.id, amount, month, year } });
  });

tool('list_savings_goals', 'List savings goals with progress percent and days remaining.', {},
  () => api('/goals'));

tool('create_savings_goal', 'Create a savings goal.',
  { name: z.string(), targetAmount: z.number().positive(), deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD') },
  (body) => api('/goals', { method: 'POST', body }));

tool('contribute_to_goal', 'Add money toward a savings goal. The goal auto-completes when the target is reached.',
  { goalId: z.number().int(), amount: z.number().positive(), notes: z.string().optional() },
  ({ goalId, amount, notes }) => api(`/goals/${goalId}/contribute`, { method: 'POST', body: { amount, notes } }));

await server.connect(new StdioServerTransport());
console.error(`finance-manager MCP server running (API: ${API})`);
