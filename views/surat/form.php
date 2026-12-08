<?php $fe = fn($f) => isset($err[$f]) ? '<span class="field-err">' . e($err[$f]) . '</span>' : ''; $o = fn($f, $d = '') => e((string)($old[$f] ?? $d)); ?>
<div class="card"><form method="post" enctype="multipart/form-data" class="stack" action="<?= e($m['base']) ?><?= $row ? '/' . (int)$row['id'] : '' ?>">
  <input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>">
  <div class="form-grid">
    <label>Nomor Surat<input name="nomor" value="<?= $o('nomor') ?>" required maxlength="100"><?= $fe('nomor') ?></label>
    <label>Tanggal<input type="date" name="tanggal" value="<?= $o('tanggal', date('Y-m-d')) ?>" required><?= $fe('tanggal') ?></label>
    <label><?= e($m['pihak']) ?><input name="pihak" value="<?= $o('pihak') ?>" required maxlength="200"><?= $fe('pihak') ?></label>
    <label>Jenis<select name="jenis_id"><?php foreach ($opt['jenis'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($old['jenis_id'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select><?= $fe('jenis_id') ?></label>
    <label>Klasifikasi<select name="klasifikasi_id"><?php foreach ($opt['klasifikasi'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($old['klasifikasi_id'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select><?= $fe('klasifikasi_id') ?></label>
    <label>Divisi<select name="divisi_id"><?php foreach ($opt['divisi'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($old['divisi_id'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select><?= $fe('divisi_id') ?></label>
    <label class="full">Perihal<textarea name="perihal" rows="3" required maxlength="500"><?= $o('perihal') ?></textarea><?= $fe('perihal') ?></label>
    <label class="full">Lampiran (pdf, jpg, png, doc, docx, xls, xlsx; maks. 2 MB)<input type="file" name="lampiran" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx">
      <?php if ($row && $row['lampiran']): ?><span class="muted">Saat ini: <?= e($row['nama_lampiran']) ?> (unggah file baru untuk mengganti)</span>
        <span style="font-weight:400"><input type="checkbox" name="hapus_lampiran" value="1" style="padding:0"> Hapus lampiran ini</span><?php endif ?><?= $fe('lampiran') ?></label>
  </div><p><button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="<?= e($m['base']) ?>">Batal</a></p>
</form></div>
