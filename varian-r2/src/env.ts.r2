type Bindings = {
  DB: D1Database;
  UPLOADS: R2Bucket;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
};

export type Env = Bindings;

// Agar `import { env } from 'cloudflare:workers'` (dipakai tes) ikut bertipe.
declare global {
  namespace Cloudflare {
    interface Env extends Bindings {}
  }
}

export type Role = 'super_admin' | 'staf' | 'pembaca';

export type User = { id: number; nama: string; username: string; role: Role };

export type AppEnv = {
  Bindings: Env;
  Variables: { user: User | null; csrf: string; session: string | null };
};

export class HttpError extends Error {
  constructor(public status: number, message = '') {
    super(message || `HTTP ${status}`);
  }
}
