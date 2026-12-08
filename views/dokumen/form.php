<?php $fe = fn($f) => isset($err[$f]) ? '<span class="field-err">' . e($err[$f]) . '</span>' : ''; ?>
<div class="card"><form method="post" enctype="multipart/form-data" class="stack" action="/dokumen<?= $row ? '/' . (int)$row['id'] : '' ?>">
  <input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>">
  <div class="form-grid">
    <label>Judul Dokumen<input name="judul" value="<?= e((string)($old['judul'] ?? '')) ?>" required maxlength="200"><?= $fe('judul') ?></label>
    <label>Klasifikasi Dokumen<select name="klasifikasi_id"><?php foreach ($opt['klasifikasi'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($old['klasifikasi_id'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select><?= $fe('klasifikasi_id') ?></label>
    <label class="full">Keterangan<textarea name="keterangan" rows="3" maxlength="1000"><?= e((string)($old['keterangan'] ?? '')) ?></textarea><?= $fe('keterangan') ?></label>
    <label class="full">File Dokumen (pdf, jpg, png, doc, docx, xls, xlsx; maks. 2 MB)<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"<?= $row ? '' : ' required' ?>>
      <?php if ($row): ?><span class="muted">Saat ini: <?= e($row['nama_asli']) ?> (unggah file baru untuk mengganti)</span><?php endif ?><?= $fe('file') ?></label>
  </div><p><button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="/dokumen">Batal</a></p>
</form></div>
