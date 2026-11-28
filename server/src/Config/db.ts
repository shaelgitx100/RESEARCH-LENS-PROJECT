import mongoose from 'mongoose';

mongoose.connection.on('connected', () => {
  console.log('[MongoDB] Connected successfully');
});

mongoose.connection.on('disconnected', () => {
  console.warn('[MongoDB] Connection disconnected');
});

mongoose.connection.on('error', (error) => {
  console.error('[MongoDB] Connection error:', error.message);
});

let connectPromise: Promise<void> | null = null;

export async function connectDB(
  uri: string | undefined = process.env.MONGODB_URI
): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!uri) {
    console.warn(
      '[MongoDB] MONGODB_URI is not configured. Database-backed routes are unavailable.'
    );
    return;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      console.log('[MongoDB] Attempting Atlas connection...');

      await mongoose.connect(uri, {
        // Atlas SRV URIs use TLS, but spelling this out makes the transport
        // requirement explicit and avoids any accidental plaintext fallback.
        tls: true,
        // Keep application data out of MongoDB's implicit `test` database when
        // the URI does not include a database path.
        dbName: process.env.MONGODB_DATABASE || 'ResearchLens',
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[MongoDB] Connection failed: ${message}`);
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export default mongoose;
