import app from './app.js';
import { env } from './Config/env.js';
import { connectDB } from './Config/db.js';

async function startServer(): Promise<void> {
  try {
    await connectDB(env.mongodbUri);

    app.listen(env.port, '0.0.0.0', () => {
      console.log(
        `ResearchLens API listening on ${env.port}`
      );
    });
  } catch (error) {
    console.error('[Server] Startup failed:', error);
    process.exit(1);
  }
}

void startServer();
