import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { deleteUpload, saveUpload, sniffType, UploadError } from '../src/lib/upload';
import { fakeFile, r2Keys, resetDb } from './helpers';

const PDF = [0x25, 0x50, 0x44, 0x46];
beforeEach(resetDb);

describe('sniffType', () => {
  test('mengenali magic number', () => {
    expect(sniffType(new Uint8Array(PDF))).toBe('pdf');
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('png');
    expect(sniffType(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe('ole');
    expect(sniffType(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe('zip');
    expect(sniffType(new TextEncoder().encode('<?php echo 1;'))).toBeNull();
    expect(sniffType(new Uint8Array(0))).toBeNull();
  });
});

describe('saveUpload', () => {
  test('PDF asli diterima, kunci acak 32 hex + ekstensi, objek tersimpan dengan content-type', async () => {
    const r = await saveUpload(env.UPLOADS, fakeFile('Laporan Q1.pdf'));
    expect(r!.key).toMatch(/^[a-f0-9]{32}\.pdf$/);
    expect(r!.name).toBe('Laporan Q1.pdf');
    const o = await env.UPLOADS.head(r!.key);
    expect(o?.httpMetadata?.contentType).toBe('application/pdf');
    const r2 = await saveUpload(env.UPLOADS, fakeFile('Laporan Q1.pdf'));
    expect(r2!.key).not.toBe(r!.key);
  });
  test('tanpa file → null', async () => {
    expect(await saveUpload(env.UPLOADS, null)).toBeNull();
    expect(await saveUpload(env.UPLOADS, new File([], ''))).toBeNull();
  });
  test('docx/xlsx (zip), doc/xls (ole), jpg, png diterima', async () => {
    expect((await saveUpload(env.UPLOADS, fakeFile('a.docx', [0x50, 0x4b, 3, 4])))!.key).toMatch(/\.docx$/);
    expect((await saveUpload(env.UPLOADS, fakeFile('a.XLSX', [0x50, 0x4b, 3, 4])))!.key).toMatch(/\.xlsx$/);
    expect((await saveUpload(env.UPLOADS, fakeFile('a.doc', [0xd0, 0xcf, 0x11, 0xe0])))!.key).toMatch(/\.doc$/);
    expect((await saveUpload(env.UPLOADS, fakeFile('a.jpeg', [0xff, 0xd8, 0xff])))!.key).toMatch(/\.jpeg$/);
    expect((await saveUpload(env.UPLOADS, fakeFile('a.png', [0x89, 0x50, 0x4e, 0x47])))!.key).toMatch(/\.png$/);
  });
  test('isi teks bernama .pdf ditolak', async () => {
    await expect(saveUpload(env.UPLOADS, fakeFile('x.pdf', '<?php system($_GET[0]);'))).rejects.toThrow(/tidak sesuai/);
  });
  test('ekstensi di luar whitelist, ganda, atau tanpa ekstensi ditolak', async () => {
    for (const n of ['x.php', 'x.pdf.exe', 'x', '.pdf', 'x.html', 'x.svg']) {
      await expect(saveUpload(env.UPLOADS, fakeFile(n))).rejects.toBeInstanceOf(UploadError);
    }
  });
  test('ekstensi cocok dengan jenis lain ditolak (png berisi pdf)', async () => {
    await expect(saveUpload(env.UPLOADS, fakeFile('x.png', PDF))).rejects.toThrow(/tidak sesuai/);
    await expect(saveUpload(env.UPLOADS, fakeFile('x.docx', PDF))).rejects.toThrow(/tidak sesuai/);
  });
  test('2 MB + 1 byte ditolak, tepat 2 MB diterima', async () => {
    await expect(saveUpload(env.UPLOADS, fakeFile('x.pdf', PDF, 2 * 1024 * 1024 + 1))).rejects.toThrow(/2 MB/);
    expect(await saveUpload(env.UPLOADS, fakeFile('x.pdf', PDF, 2 * 1024 * 1024))).not.toBeNull();
  });
  test('nama berisi path → hanya basename; kunci tanpa slash', async () => {
    const r = await saveUpload(env.UPLOADS, fakeFile('../../x.pdf'));
    expect(r!.name).toBe('x.pdf');
    expect(r!.key).not.toContain('/');
    const w = await saveUpload(env.UPLOADS, fakeFile('C:\\fakepath\\y.pdf'));
    expect(w!.name).toBe('y.pdf');
  });
  test('nama sangat panjang dipotong 150 karakter', async () => {
    const r = await saveUpload(env.UPLOADS, fakeFile(`${'a'.repeat(300)}.pdf`));
    expect([...r!.name].length).toBe(150);
  });
  test('penolakan tidak meninggalkan objek R2', async () => {
    for (const f of [fakeFile('x.php'), fakeFile('x.pdf', 'teks'), fakeFile('x.pdf', PDF, 2 * 1024 * 1024 + 1)]) await saveUpload(env.UPLOADS, f).catch(() => null);
    expect(await r2Keys()).toEqual([]);
  });
});

describe('deleteUpload', () => {
  test('menghapus kunci sah; kunci tak sah tak menghapus apa pun', async () => {
    const r = await saveUpload(env.UPLOADS, fakeFile('a.pdf'));
    await env.UPLOADS.put('rahasia.txt', 'x');
    for (const bad of ['../x', 'rahasia.txt', '', null, 'A'.repeat(32) + '.pdf']) await deleteUpload(env.UPLOADS, bad);
    expect((await r2Keys()).sort()).toEqual([r!.key, 'rahasia.txt'].sort());
    await deleteUpload(env.UPLOADS, r!.key);
    expect(await r2Keys()).toEqual(['rahasia.txt']);
  });
});
