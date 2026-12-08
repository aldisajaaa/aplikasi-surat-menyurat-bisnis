export type Page<T> = { rows: T[]; total: number; page: number; pages: number; from: number; to: number };

/**
 * Paginasi: `rowsSql` tanpa LIMIT/OFFSET (ditambahkan di sini). `page` bisa berupa apa saja dari query string;
 * nilai bukan angka positif menjadi 1, melebihi halaman terakhir dipotong ke halaman terakhir.
 */
export async function paginate<T = Record<string, unknown>>(
  db: D1Database,
  countSql: string,
  rowsSql: string,
  params: unknown[],
  page: unknown,
  perPage: number,
): Promise<Page<T>> {
  const per = Math.max(1, Math.floor(perPage));
  const counted = await db.prepare(countSql).bind(...params).raw<number[]>();
  const total = Number(counted[0]?.[0] ?? 0);
  const pages = Math.max(1, Math.ceil(total / per));
  const wanted = typeof page === 'number' && Number.isInteger(page) ? page : typeof page === 'string' && /^\d+$/.test(page) ? Number(page) : 1;
  const cur = Math.min(Math.max(1, wanted), pages);
  const rs = await db
    .prepare(`${rowsSql} LIMIT ${per} OFFSET ${(cur - 1) * per}`)
    .bind(...params)
    .all<T>();
  const rows = rs.results;
  return {
    rows,
    total,
    page: cur,
    pages,
    from: total ? (cur - 1) * per + 1 : 0,
    to: total ? (cur - 1) * per + rows.length : 0,
  };
}

/** Jumlah baris per halaman dari `?per=`: hanya 10/25/50, selain itu 10. */
export function perPageOf(q: URLSearchParams): 10 | 25 | 50 {
  const n = Number(q.get('per'));
  return n === 25 || n === 50 ? n : 10;
}
