import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server/src/app.js';
import { connectDB } from '../server/src/Config/db.js';
import { env } from '../server/src/Config/env.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await connectDB(env.mongodbUri);
    return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server initialization failed.';
    console.error('[Vercel API] Handler error:', message);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'API server error. Please try again.' }));
    }
  }
}
