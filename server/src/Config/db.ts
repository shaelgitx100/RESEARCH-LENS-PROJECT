
import mongoose from 'mongoose';

const INITIAL_RETRY_DELAY_MS = 5_000;
const MAX_RETRY_DELAY_MS = 60_000;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryAttempt = 0;
let activeUri: string | undefined;

mongoose.connection.on('connected', () => {
  console.log('[MongoDB] Connected successfully');
});

mongoose.connection.on('disconnected', () => {
  console.warn('[MongoDB] Connection disconnected');
});

mongoose.connection.on('error', (error) => {
  console.error('[MongoDB] Connection error:', error.message);
});

function scheduleRetry(uri: string): void {
  if (retryTimer) return;

  const delay = Math.min(
    INITIAL_RETRY_DELAY_MS * 2 ** retryAttempt,
    MAX_RETRY_DELAY_MS
  );
  retryAttempt += 1;

  console.warn(`[MongoDB] Retrying connection in ${Math.round(delay / 1000)}s`);
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void connectDB(uri);
  }, delay);
}

export async function connectDB(
  uri: string | undefined = process.env.MONGODB_URI
): Promise<void> {
  if (uri !== activeUri) {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = undefined;
    retryAttempt = 0;
    activeUri = uri;
  }

  if (!uri) {
    console.warn(
      '[MongoDB] MONGODB_URI is not configured. Database-backed routes are unavailable.'
    );
    return;
  }

  try {
    console.log('[MongoDB] Attempting Atlas connection...');

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
    });

    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = undefined;
    retryAttempt = 0;
    console.log('[MongoDB] Connected successfully');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[MongoDB] Connection failed: ${message}`);
    scheduleRetry(uri);
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export default mongoose;
