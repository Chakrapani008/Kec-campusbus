import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

async function initAdmin() {
  await connectDatabase();

  const existing = await User.findOne({ email: env.adminEmail.toLowerCase(), role: 'admin' });
  if (existing) {
    console.log(`[InitAdmin] Admin account already exists: ${existing.email}`);
    await disconnectDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  const admin = await User.create({
    name: env.adminName,
    email: env.adminEmail.toLowerCase(),
    passwordHash,
    role: 'admin',
    approvalStatus: 'approved',
    isActive: true,
  });

  console.log(`[InitAdmin] Created initial KEC Admin account: ${admin.email}`);
  await disconnectDatabase();
}

initAdmin().catch(async (err) => {
  console.error('[InitAdmin Error]', err);
  await disconnectDatabase();
  process.exit(1);
});
