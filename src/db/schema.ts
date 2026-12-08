/** Skema D1 (idempoten) dan data referensi awal. Dijalankan saat cold start, bukan saat deploy. */

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('super_admin','staf','pembaca')))`,
  `CREATE TABLE IF NOT EXISTS divisi(id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL UNIQUE)`,
  `CREATE TABLE IF NOT EXISTS jenis_surat(id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL UNIQUE)`,
  `CREATE TABLE IF NOT EXISTS klasifikasi(id INTEGER PRIMARY KEY AUTOINCREMENT, kode TEXT NOT NULL UNIQUE, nama TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS surat(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    arah TEXT NOT NULL CHECK(arah IN ('masuk','keluar')),
    nomor TEXT NOT NULL, tanggal TEXT NOT NULL, pihak TEXT NOT NULL, perihal TEXT NOT NULL,
    klasifikasi_id INTEGER NOT NULL REFERENCES klasifikasi(id),
    divisi_id INTEGER NOT NULL REFERENCES divisi(id),
    jenis_id INTEGER NOT NULL REFERENCES jenis_surat(id),
    lampiran TEXT, nama_lampiran TEXT,
    dibuat_oleh INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    UNIQUE(arah, nomor))`,
  `CREATE TABLE IF NOT EXISTS dokumen(
    id INTEGER PRIMARY KEY AUTOINCREMENT, judul TEXT NOT NULL,
    klasifikasi_id INTEGER NOT NULL REFERENCES klasifikasi(id),
    file TEXT NOT NULL, nama_asli TEXT, keterangan TEXT,
    diunggah_oleh INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts(username, at)`,
  `CREATE TABLE IF NOT EXISTS sessions(
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
];

let ready: Promise<void> | null = null;

/** Buat skema + data referensi awal bila belum ada. Aman dipanggil paralel; hasil di-memo per isolate. */
export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = db
      .batch(SCHEMA.map((s) => db.prepare(s)))
      .then(() => seedReferensi(db))
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready;
}

/** Hanya untuk tes: paksa ensureSchema menjalankan ulang. */
export function resetSchemaMemo(): void {
  ready = null;
}

export async function seedReferensi(db: D1Database): Promise<void> {
  const stmts: D1PreparedStatement[] = [];
  for (const n of ['Sekretariat', 'Bisnis', 'Umum']) stmts.push(db.prepare('INSERT OR IGNORE INTO divisi(nama) VALUES(?)').bind(n));
  for (const n of ['Undangan', 'Pemberitahuan', 'Permohonan', 'Penawaran']) stmts.push(db.prepare('INSERT OR IGNORE INTO jenis_surat(nama) VALUES(?)').bind(n));
  for (const [k, n] of [['100', 'Umum'], ['200', 'Bisnis']]) stmts.push(db.prepare('INSERT OR IGNORE INTO klasifikasi(kode,nama) VALUES(?,?)').bind(k, n));
  await db.batch(stmts);
}
