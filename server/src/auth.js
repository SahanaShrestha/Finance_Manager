import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from './db.js';
import { asyncHandler, HttpError } from './utils.js';

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  console.error('JWT_SECRET is missing or too short (need 32+ characters). See server/.env.example');
  process.exit(1);
}

const TOKEN_LIFETIME = '7d';
// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Simple in-memory brute-force protection: 8 failed attempts per IP per 15 minutes.
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 8;

function loginLimiter(req, res, next) {
  const now = Date.now();
  let entry = attempts.get(req.ip);
  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + WINDOW_MS };
    attempts.set(req.ip, entry);
  }
  if (entry.count >= MAX_FAILS) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again in a few minutes.' });
  }
  req.loginAttempt = entry;
  next();
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

const router = Router();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, 'Enter a valid email and password');
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    req.loginAttempt.count++;
    throw new HttpError(401, 'Invalid email or password');
  }

  attempts.delete(req.ip);
  const token = jwt.sign({ sub: String(user.id) }, secret, { expiresIn: TOKEN_LIFETIME, algorithm: 'HS256' });
  res.json({ token, user: { id: user.id, email: user.email } });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: Number(req.userId) } });
  if (!user) return res.status(401).json({ error: 'Account no longer exists' });
  res.json({ id: user.id, email: user.email });
}));

export default router;
