// Usage (from server/): node prisma/apply-prescriptions.mjs   -- creates the two prescription tables if they do not exist.
import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const sql = fs.readFileSync(new URL('./prescriptions.sql', import.meta.url), 'utf8');
for (const stmt of sql.split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) await prisma.$executeRawUnsafe(stmt);
console.log('Prescription tables ready:', await prisma.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_name IN ('Medication','PrescriptionItem') ORDER BY 1`);
await prisma.$disconnect();
