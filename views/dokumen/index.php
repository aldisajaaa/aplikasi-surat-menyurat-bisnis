<div class="card">
  <?php $addUrl = '/dokumen/create'; $canAdd = Auth::can('tulis'); require APP_ROOT . '/views/partials/table_tools.php'; ?>
  <form method="get" class="tools" style="justify-content:flex-start"><input type="hidden" name="q" value="<?= e($_GET['q'] ?? '') ?>"><input type="hidden" name="per" value="<?= per_page() ?>">
    <label>Klasifikasi: <select name="klasifikasi" onchange="this.form.submit()"><option value="">Semua</option><?php foreach ($opt['klasifikasi'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($_GET['klasifikasi'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select></label></form>
  <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>No.</th><th>Judul</th><th>Klasifikasi</th><th>File</th><th>Diunggah</th><th class="aksi">Aksi</th></tr></thead><tbody>
  <?php foreach ($pg['rows'] as $i => $r): ?><tr><td><?= $pg['from'] + $i ?>.</td>
    <td><strong><?= e($r['judul']) ?></strong><?php if ($r['keterangan']): ?><br><span class="muted"><?= e($r['keterangan']) ?></span><?php endif ?></td>
    <td><?= e($r['klasifikasi_kode'] . ' - ' . $r['klasifikasi_nama']) ?></td>
    <td><a href="/dokumen/<?= (int)$r['id'] ?>/unduh"><?= e($r['nama_asli']) ?></a></td>
    <td><?= e(substr($r['created_at'], 0, 10)) ?><br><span class="muted"><?= e($r['pengunggah']) ?></span></td>
    <td class="aksi"><?php if (Auth::can('tulis')): ?><a class="ico-btn ico-edit" href="/dokumen/<?= (int)$r['id'] ?>/edit" title="Ubah">&#9998;</a><?php endif ?>
      <?php if (Auth::can('hapus')): ?><form method="post" action="/dokumen/<?= (int)$r['id'] ?>/delete" data-confirm="Hapus dokumen ini?"><input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>"><button class="ico-btn ico-del" title="Hapus">&#128465;</button></form><?php endif ?></td></tr>
  <?php endforeach ?>
  <?php if (!$pg['rows']): ?><tr><td colspan="6" class="empty">Tidak ada data.</td></tr><?php endif ?>
  </tbody></table></div>
  <?php require APP_ROOT . '/views/partials/pagination.php'; ?>
</div>
