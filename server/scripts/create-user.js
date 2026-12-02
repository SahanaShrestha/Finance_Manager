// Usage:  npm run create-user -- you@example.com "your password"
// Run again with the same email to reset the password.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const [emailArg, password] = process.argv.slice(2);
if (!emailArg || !password) {
  console.error('Usage: npm run create-user -- you@example.com "your password"');
  process.exit(1);
}
const email = emailArg.trim().toLowerCase();
if (!/^\S+@\S+\.\S+$/.test(email)) { console.error('Invalid email address'); process.exit(1); }
if (password.length < 8) { console.error('Password must be at least 8 characters'); process.exit(1); }

const prisma = new PrismaClient();
try {
  const existing = await prisma.user.findMany();
  if (existing.length > 0 && !existing.some((u) => u.email === email)) {
    console.error(`This is a single-user app and an account already exists (${existing[0].email}).`);
    console.error('Use that same email to reset its password.');
    process.exit(1);
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({ where: { email }, update: { passwordHash }, create: { email, passwordHash } });
  console.log(`Account ready: ${email}`);
} finally {
  await prisma.$disconnect();
}
