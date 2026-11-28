import app from './app.js';
import { env } from './Config/env.js';
import { connectDB } from './Config/db.js';

async function startServer(): Promise<void> {
  try {
    const server = app.listen(env.port, '0.0.0.0', () => {
      console.log(`ResearchLens API listening on ${env.port}`);
      // Start accepting requests before the database handshake completes so
      // the Vite proxy does not get ECONNREFUSED during MongoDB startup.
      void connectDB(env.mongodbUri);
    });
    server.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        console.error(
          `[Server] Port ${env.port} is already in use. Another ResearchLens API instance may already be running; stop it or set a different PORT in server/.env.`
        );
        return;
      }
      console.error('[Server] Could not start:', error);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error('[Server] Startup failed:', error);
    process.exit(1);
  }
}

void startServer();
