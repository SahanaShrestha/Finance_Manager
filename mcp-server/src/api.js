// Talks to the finance REST API (logs in with FINANCE_EMAIL / FINANCE_PASSWORD, re-logs in if the token expires).
export const API = (process.env.API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const EMAIL = process.env.FINANCE_EMAIL;
const PASSWORD = process.env.FINANCE_PASSWORD;
let token = null;

async function login() {
  if (!EMAIL || !PASSWORD) throw new Error('FINANCE_EMAIL and FINANCE_PASSWORD are not set for the MCP server.');
  let res;
  try {
    res = await fetch(API + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
  } catch {
    throw new Error(`Cannot reach the finance API at ${API}. It may be waking up - try again in a minute.`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Login failed: ${data?.error || res.status}`);
  token = data.token;
}

export async function api(path, { method = 'GET', body } = {}, retry = true) {
  if (!token) await login();
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Cannot reach the finance API at ${API}. It may be waking up - try again in a minute.`);
  }
  if (res.status === 401 && retry) {
    token = null;
    return api(path, { method, body }, false);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || `API returned HTTP ${res.status}`);
  return data;
}

export const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
