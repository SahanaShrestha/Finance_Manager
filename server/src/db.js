import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';

// Send Decimal columns to the client as plain numbers instead of strings.
Prisma.Decimal.prototype.toJSON = function () {
  return this.toNumber();
};

export const prisma = new PrismaClient();
export { Prisma };
