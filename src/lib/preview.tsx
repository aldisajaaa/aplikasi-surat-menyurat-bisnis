import { contentDisposition } from './validate';

const INLINE_EXT = ['pdf', 'jpg', 'jpeg', 'png'];
const extOf = (key: string): string => key.split('.').pop() ?? '';

/** Hanya pdf/jpg/png yang boleh tampil di browser; tipe lain selalu diunduh. */
export const canPreview = (key: string | null | undefined): boolean => !!key && INLINE_EXT.includes(extOf(key));

/** Respons berkas: `inline` hanya dihormati untuk tipe yang aman dipratinjau. */
export function fileResponse(bytes: Uint8Array, contentType: string, key: string, name: string, inline: boolean): Response {
  const show = inline && canPreview(key);
  const headers: Record<string, string> = {
    'content-type': contentType,
    'content-length': String(bytes.length),
    'x-content-type-options': 'nosniff',
    'content-disposition': show ? contentDisposition(name).replace(/^attachment/, 'inline') : contentDisposition(name),
    'cache-control': 'private, no-store',
  };
  if (show && extOf(key) !== 'pdf') headers['content-security-policy'] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'";
  return new Response(bytes, { headers });
}

/** Kartu pratinjau berkas: PDF di iframe, gambar di <img>, selain itu pesan + tombol unduh. */
export function Preview({ src, fileKey, name }: { src: string; fileKey: string | null | undefined; name: string | null | undefined }) {
  if (!fileKey) return null;
  const inlineSrc = `${src}?inline=1`;
  const ext = extOf(fileKey);
  return (
    <div class="card preview" id="pratinjau">
      <div class="preview-bar">
        <strong>Pratinjau berkas</strong>
        <span class="muted">{name}</span>
        <span class="spacer" />
        {canPreview(fileKey) ? (
          <a class="btn btn-light" href={inlineSrc} target="_blank" rel="noopener">Buka di tab baru</a>
        ) : null}
        <a class="btn btn-primary" href={src}>Unduh</a>
      </div>
      {ext === 'pdf' ? (
        <iframe class="preview-frame" src={inlineSrc} title={`Pratinjau ${name ?? ''}`} />
      ) : ext === 'jpg' || ext === 'jpeg' || ext === 'png' ? (
        <div class="preview-img">
          <img src={inlineSrc} alt={name ?? 'Pratinjau'} />
        </div>
      ) : (
        <p class="muted preview-none">Pratinjau tidak tersedia untuk tipe berkas ini (.{ext}). Unduh untuk membukanya.</p>
      )}
    </div>
  );
}
