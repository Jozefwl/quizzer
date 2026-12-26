// Local development without Docker or an installed MongoDB: npm run dev
// Data lives in memory and is gone after you stop the script.
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI ??= mongo.getUri('quizzer');
process.env.JWT_SECRET ??= 'local-development-only-secret-0123456789';
process.env.PUBLIC_URL ??= 'http://localhost:5173';
process.env.SECURE_COOKIES ??= 'false';

await import('../src/index.js');
