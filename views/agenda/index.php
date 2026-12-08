<div class="card">
  <form method="get" class="tools no-print" style="justify-content:flex-start;align-items:flex-end">
    <label class="stack">Dari<input type="date" name="dari" value="<?= e($dari) ?>"></label>
    <label class="stack">Sampai<input type="date" name="sampai" value="<?= e($sampai) ?>"></label>
    <label class="stack">Jenis<select name="arah"><?php foreach (['semua' => 'Masuk & Keluar', 'masuk' => 'Surat Masuk', 'keluar' => 'Surat Keluar'] as $k => $l): ?><option value="<?= $k ?>"<?= $arah === $k ? ' selected' : '' ?>><?= $l ?></option><?php endforeach ?></select></label>
    <button class="btn btn-primary" type="submit">Tampilkan</button>
    <?php if (!$error): ?><button class="btn btn-light" type="button" onclick="window.print()">Cetak</button><?php endif ?>
  </form>
  <?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php else: ?>
  <div class="print-head"><h2 style="margin:0 0 4px">Buku Agenda</h2><p class="muted" style="margin:0 0 12px">Periode <?= e($dari) ?> s.d. <?= e($sampai) ?> &middot; <?= ['semua' => 'Surat Masuk & Keluar', 'masuk' => 'Surat Masuk', 'keluar' => 'Surat Keluar'][$arah] ?> &middot; dicetak <?= date('Y-m-d H:i') ?></p></div>
  <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>No.</th><th>Tanggal</th><th>Arah</th><th>Nomor Surat</th><th>Pengirim/Tujuan</th><th>Perihal</th><th>Klasifikasi</th><th>Divisi</th></tr></thead><tbody>
  <?php foreach ($rows as $i => $r): ?><tr><td><?= $i + 1 ?>.</td><td><?= e($r['tanggal']) ?></td><td><?= $r['arah'] === 'masuk' ? 'Masuk' : 'Keluar' ?></td><td><?= e($r['nomor']) ?></td><td><?= e($r['pihak']) ?></td><td><?= e($r['perihal']) ?></td><td><?= e($r['klasifikasi_kode']) ?></td><td><?= e($r['divisi_nama']) ?></td></tr><?php endforeach ?>
  <?php if (!$rows): ?><tr><td colspan="8" class="empty">Tidak ada data.</td></tr><?php endif ?>
  </tbody></table></div><?php endif ?>
</div>
