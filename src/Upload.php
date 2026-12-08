<?php
declare(strict_types=1);

/** Penyimpanan lampiran yang divalidasi: ekstensi whitelist + isi file (finfo) + ukuran. */
final class Upload
{
    public const MAX_BYTES = 5 * 1024 * 1024;
    public static ?string $dir = null;

    private const TYPES = [
        'pdf' => ['application/pdf'],
        'jpg' => ['image/jpeg'], 'jpeg' => ['image/jpeg'], 'png' => ['image/png'],
        'doc' => ['application/msword', 'application/CDFV2', 'application/x-ole-storage', 'application/vnd.ms-office'],
        'xls' => ['application/vnd.ms-excel', 'application/CDFV2', 'application/x-ole-storage', 'application/vnd.ms-office'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
        'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
    ];

    /** PHP mengosongkan $_POST bila body melebihi post_max_size; deteksi kasus itu. */
    public static function exceedsPostLimit(array $server, array $post): bool
    {
        return ($server['REQUEST_METHOD'] ?? '') === 'POST' && (int)($server['CONTENT_LENGTH'] ?? 0) > 0 && $post === [];
    }

    public static function dir(): string { return self::$dir ?? APP_ROOT . '/storage/uploads'; }

    /** @return ?string nama file tersimpan; null bila tidak ada file. @throws InvalidArgumentException */
    public static function save(?array $file): ?string
    {
        if ($file === null || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return null;
        $err = $file['error'];
        if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) throw new InvalidArgumentException('Ukuran lampiran melebihi batas server (' . ini_get('upload_max_filesize') . '). Batas aplikasi 5 MB; naikkan upload_max_filesize di PHP bila perlu.');
        if ($err !== UPLOAD_ERR_OK) throw new InvalidArgumentException('Lampiran gagal diunggah.');
        $tmp = (string)$file['tmp_name'];
        if (!is_file($tmp) || filesize($tmp) > self::MAX_BYTES) throw new InvalidArgumentException('Ukuran lampiran maksimal 5 MB.');
        $ext = strtolower(pathinfo(basename((string)$file['name']), PATHINFO_EXTENSION));
        if (!isset(self::TYPES[$ext])) throw new InvalidArgumentException('Tipe lampiran tidak diizinkan (pdf, jpg, png, doc, docx, xls, xlsx).');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
        if (!in_array($mime, self::TYPES[$ext], true)) throw new InvalidArgumentException('Isi file tidak sesuai dengan ekstensinya.');
        if (!is_dir(self::dir())) mkdir(self::dir(), 0775, true);
        $name = bin2hex(random_bytes(16)) . '.' . $ext;
        $dest = self::dir() . '/' . $name;
        $ok = defined('APP_TESTING') ? copy($tmp, $dest) : (is_uploaded_file($tmp) && move_uploaded_file($tmp, $dest));
        if (!$ok) throw new InvalidArgumentException('Lampiran gagal disimpan.');
        return $name;
    }

    public static function delete(?string $name): void
    {
        if ($name === null || !preg_match('/^[a-f0-9]{32}\.[a-z]{3,4}$/', $name)) return;
        $p = self::dir() . '/' . $name;
        if (is_file($p)) unlink($p);
    }

    public static function path(string $name): ?string
    {
        if (!preg_match('/^[a-f0-9]{32}\.[a-z]{3,4}$/', $name)) return null;
        $p = self::dir() . '/' . $name;
        return is_file($p) ? $p : null;
    }
}
