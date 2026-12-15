/**
 * Creates (or updates the role/password of) an admin account. Admins cannot register themselves,
 * so the first one comes from here.
 *
 *   ADMIN_EMAIL=you@company.com ADMIN_NAME="Your Name" ADMIN_ROLE=SUPER_ADMIN \
 *     pnpm --filter @gatherly/api admin:create
 *
 * ADMIN_PASSWORD is optional: when missing, a strong random one is generated and printed ONCE.
 * Two-factor is set up by the admin on first sign-in. Needs DATABASE_URL.
 */
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { AdminRole } from '../generated/prisma/enums.js';
import { PrismaClient } from '../generated/prisma/client.js';

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME, ADMIN_ROLE = 'SUPER_ADMIN' } = process.env;
if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_NAME) {
  throw new Error('DATABASE_URL, ADMIN_EMAIL and ADMIN_NAME are required');
}
if (!Object.values(AdminRole).includes(ADMIN_ROLE as never)) {
  throw new Error(`ADMIN_ROLE must be one of: ${Object.values(AdminRole).join(', ')}`);
}

const generated = !process.env.ADMIN_PASSWORD;
const password = process.env.ADMIN_PASSWORD ?? randomBytes(18).toString('base64url');
if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: DATABASE_URL, max: 1 }),
});
try {
  const email = ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  const admin = await prisma.adminUser.upsert({
    where: { email },
    update: {
      displayName: ADMIN_NAME,
      role: ADMIN_ROLE as AdminRole,
      passwordHash,
      isActive: true,
    },
    create: { email, displayName: ADMIN_NAME, role: ADMIN_ROLE as AdminRole, passwordHash },
  });
  console.log(`Admin ready: ${admin.email} (${admin.role})`);
  if (generated)
    console.log(`Temporary password (shown once, change it after signing in): ${password}`);
} finally {
  await prisma.$disconnect();
}
