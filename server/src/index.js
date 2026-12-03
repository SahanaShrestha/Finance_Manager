import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ZodError } from 'zod';
import { HttpError } from './utils.js';
import transactions from './routes/transactions.js';
import categories from './routes/categories.js';
import budgets from './routes/budgets.js';
import goals from './routes/goals.js';
import reports from './routes/reports.js';
import recurring from './routes/recurring.js';
import { startRecurringJob } from './jobs/recurring.js';
import authRouter, { requireAuth } from './auth.js';

const app = express();
// Behind Render's proxy, trust it so req.ip is the real visitor (needed for the login rate limit).
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);

// Everything below this line requires a valid login token.
app.use('/api', requireAuth);
app.use('/api/transactions', transactions);
app.use('/api/categories', categories);
app.use('/api/budgets', budgets);
app.use('/api/goals', goals);
app.use('/api/reports', reports);
app.use('/api/recurring', recurring);

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ZodError) {
    const msg = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
    return res.status(400).json({ error: msg, issues: err.issues });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.code === 'P2002') return res.status(409).json({ error: 'A record with these values already exists' });
  if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = process.env.PORT || 5000;
app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
  startRecurringJob();
});
