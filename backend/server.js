import http from 'http';
import app from './app.js';
import { env, validateStartupEnvironment } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { initSocketServer } from './sockets/socketHandler.js';

async function startServer() {
  const warnings = validateStartupEnvironment();
  warnings.forEach((w) => console.warn(`[KEC CampusBus Config Warning] ${w}`));

  await connectDatabase();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[KEC CampusBus] Server running on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[KEC CampusBus] Failed to start server:', err);
  process.exit(1);
});
