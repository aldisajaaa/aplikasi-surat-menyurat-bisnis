import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { page } from '../lib/http';

export const homeRoutes = new Hono<AppEnv>();

// Sementara: diganti dashboard sebenarnya pada Task 10.
homeRoutes.get('/', (c) =>
  page(c, { title: 'Dashboard', breadcrumb: [] }, <div class="card"><p>Selamat datang, {c.get('user')!.nama}.</p></div>),
);
