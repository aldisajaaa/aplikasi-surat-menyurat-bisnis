<div class="card"><table class="tbl"><tbody>
  <tr><th>Nomor Surat</th><td><?= e($row['nomor']) ?></td></tr><tr><th>Tanggal</th><td><?= e($row['tanggal']) ?></td></tr>
  <tr><th><?= e($m['pihak']) ?></th><td><?= e($row['pihak']) ?></td></tr><tr><th>Perihal</th><td><?= e($row['perihal']) ?></td></tr>
  <tr><th>Jenis</th><td><?= e($row['jenis_nama']) ?></td></tr><tr><th>Klasifikasi</th><td><?= e($row['klasifikasi_kode'] . ' - ' . $row['klasifikasi_nama']) ?></td></tr>
  <tr><th>Divisi</th><td><?= e($row['divisi_nama']) ?></td></tr>
  <tr><th>Lampiran</th><td><?php if ($row['lampiran']): ?><a href="<?= e($m['base']) ?>/<?= (int)$row['id'] ?>/lampiran"><?= e($row['nama_lampiran']) ?></a><?php else: ?>-<?php endif ?></td></tr>
</tbody></table><p><a class="btn btn-light" href="<?= e($m['base']) ?>">Kembali</a></p></div>
