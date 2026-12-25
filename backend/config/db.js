import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';

function isSrvDnsError(err) {
  const msg = String(err?.message || '');
  return (
    msg.includes('querySrv') ||
    msg.includes('queryTxt') ||
    err?.syscall === 'querySrv' ||
    err?.syscall === 'queryTxt'
  );
}

export async function connectDatabase(uri = env.mongodbUri) {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri);
  } catch (err) {
    // On some Windows networks Node's c-ares resolver defaults to 127.0.0.1 and refuses SRV lookups.
    if (String(uri).startsWith('mongodb+srv://') && isSrvDnsError(err)) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri);
    } else {
      throw err;
    }
  }
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
