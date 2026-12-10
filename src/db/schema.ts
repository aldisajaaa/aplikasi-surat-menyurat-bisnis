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
  `CREATE TABLE IF NOT EXISTS berkas_chunk(key TEXT NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(key, idx))`,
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

/** Isi data referensi awal hanya pada tabel yang masih kosong (hapus/ubah oleh admin tidak dikembalikan). */
export async function seedReferensi(db: D1Database): Promise<void> {
  const stmts: D1PreparedStatement[] = [];
  const guard = (t: string) => `WHERE NOT EXISTS (SELECT 1 FROM ${t})`;
  // Tiap tabel diisi seluruhnya dalam satu pernyataan agar hanya terjadi bila tabel kosong.
  stmts.push(db.prepare(`INSERT INTO divisi(nama) SELECT column1 FROM (VALUES ('Sekretariat'),('Bisnis'),('Umum')) ${guard('divisi')}`));
  stmts.push(db.prepare(`INSERT INTO jenis_surat(nama) SELECT column1 FROM (VALUES ('Undangan'),('Pemberitahuan'),('Permohonan'),('Penawaran')) ${guard('jenis_surat')}`));
  stmts.push(db.prepare(`INSERT INTO klasifikasi(kode,nama) SELECT column1, column2 FROM (VALUES ('100','Umum'),('200','Bisnis')) ${guard('klasifikasi')}`));
  await db.batch(stmts);
}
