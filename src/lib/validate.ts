/** Tanggal ketat `YYYY-MM-DD` dan harus tanggal nyata. */
export function validDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Escape `\`, `%`, `_` untuk dipakai dengan `LIKE ? ESCAPE '\'`. */
export function likeEscape(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Header Content-Disposition aman: fallback ASCII + `filename*` UTF-8 (RFC 5987), tanpa CR/LF/NUL/kutip/slash. */
export function contentDisposition(name: string): string {
  const clean = name.replace(/[\r\n\0]/g, '');
  let ascii = '';
  for (const ch of clean) ascii += /[\x20-\x7e]/.test(ch) && !/["\\/]/.test(ch) ? ch : '_';
  const encoded = encodeURIComponent(clean).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
