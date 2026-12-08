<?php if (!empty($defaultPass)): ?><div class="alert alert-danger"><strong>Peringatan keamanan:</strong> akun <code>admin</code> masih memakai sandi bawaan. <a href="/pengguna/<?= (int)Auth::user()['id'] ?>/edit"><u>Ganti sandi sekarang</u></a>.</div><?php endif ?>
<div class="stat-grid">
  <div class="stat"><span class="muted">Surat Masuk (bulan ini)</span><b><?= $s['masuk_bulan'] ?></b></div>
  <div class="stat"><span class="muted">Surat Keluar (bulan ini)</span><b><?= $s['keluar_bulan'] ?></b></div>
  <div class="stat"><span class="muted">Total Surat Masuk</span><b><?= $s['total_masuk'] ?></b></div>
  <div class="stat"><span class="muted">Total Surat Keluar</span><b><?= $s['total_keluar'] ?></b></div>
  <div class="stat"><span class="muted">Total Dokumen</span><b><?= $s['total_dokumen'] ?></b></div>
</div>
<div class="card"><h3 style="margin-top:0">5 Surat Terbaru</h3>
  <table class="tbl"><thead><tr><th>Arah</th><th>Nomor Surat</th><th>Tanggal</th><th>Pengirim/Tujuan</th><th>Perihal</th></tr></thead><tbody>
  <?php foreach ($s['terbaru'] as $r): ?><tr><td><?= $r['arah'] === 'masuk' ? 'Masuk' : 'Keluar' ?></td>
    <td><a href="/surat-<?= e($r['arah']) ?>/<?= (int)$r['id'] ?>"><?= e($r['nomor']) ?></a></td><td><?= e($r['tanggal']) ?></td><td><?= e($r['pihak']) ?></td><td><?= e($r['perihal']) ?></td></tr><?php endforeach ?>
  <?php if (!$s['terbaru']): ?><tr><td colspan="5" class="empty">Belum ada surat.</td></tr><?php endif ?>
  </tbody></table></div>
