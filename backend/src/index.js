import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { connectDb } from './db.js';
import { realClock } from './lib/clock.js';
import { createTokens } from './lib/tokens.js';
import { attachRealtime } from './realtime.js';
import { createGameEngine } from './services/gameEngine.js';

const config = loadConfig(process.env);
await connectDb(config.mongoUri);

const engine = createGameEngine({ clock: realClock });
const server = http.createServer(createApp({ config, engine }));
const realtime = attachRealtime(server, { tokens: createTokens(config.jwtSecret), engine, clock: realClock });
await engine.sync();
const syncing = setInterval(() => engine.sync().catch((error) => console.error('Sync failed', error)), 2000);
server.listen(config.port, () => console.log(`Backend listens on port ${config.port}`));

// Kubernetes sends SIGTERM before it replaces the pod. Running games continue in the next one.
async function shutDown() {
  clearInterval(syncing);
  engine.stop();
  await realtime.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);
