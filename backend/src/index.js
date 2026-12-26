import http from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { connectDb } from './db.js';

const config = loadConfig(process.env);
await connectDb(config.mongoUri);
const server = http.createServer(createApp({ config }));
server.listen(config.port, () => console.log(`Backend listens on port ${config.port}`));
