<?php $f ??= []; $opt ??= ['klasifikasi' => []]; ?>
<div class="card">
  <?php $addUrl = $m['base'] . '/create'; $canAdd = Auth::can('tulis'); require APP_ROOT . '/views/partials/table_tools.php'; ?>
  <form method="get" class="tools" style="justify-content:flex-start;align-items:flex-end">
    <input type="hidden" name="q" value="<?= e($_GET['q'] ?? '') ?>"><input type="hidden" name="per" value="<?= per_page() ?>">
    <label class="stack">Dari<input type="date" name="dari" value="<?= e($f['dari'] ?? '') ?>"></label>
    <label class="stack">Sampai<input type="date" name="sampai" value="<?= e($f['sampai'] ?? '') ?>"></label>
    <label class="stack">Klasifikasi<select name="klasifikasi"><option value="">Semua</option><?php foreach ($opt['klasifikasi'] as $x): ?><option value="<?= (int)$x['id'] ?>"<?= (string)($f['klasifikasi'] ?? '') === (string)$x['id'] ? ' selected' : '' ?>><?= e($x['label']) ?></option><?php endforeach ?></select></label>
    <button class="btn btn-light" type="submit">Terapkan</button>
  </form>
  <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>No.</th><th>Nomor Surat</th><th>Tanggal</th><th><?= e($m['pihak']) ?></th><th>Perihal</th><th>Jenis</th><th>Divisi</th><th>Lampiran</th><th class="aksi">Aksi</th></tr></thead><tbody>
  <?php foreach ($pg['rows'] as $i => $r): ?><tr><td><?= $pg['from'] + $i ?>.</td>
    <td><a href="<?= e($m['base']) ?>/<?= (int)$r['id'] ?>"><?= e($r['nomor']) ?></a></td><td><?= e($r['tanggal']) ?></td><td><?= e($r['pihak']) ?></td><td><?= e($r['perihal']) ?></td>
    <td><?= e($r['jenis_nama']) ?></td><td><?= e($r['divisi_nama']) ?></td>
    <td><?php if ($r['lampiran']): ?><a href="<?= e($m['base']) ?>/<?= (int)$r['id'] ?>/lampiran" title="Unduh"><?= e($r['nama_lampiran']) ?></a><?php else: ?>-<?php endif ?></td>
    <td class="aksi"><?php if (Auth::can('tulis')): ?><a class="ico-btn ico-edit" href="<?= e($m['base']) ?>/<?= (int)$r['id'] ?>/edit" title="Ubah">&#9998;</a><?php endif ?>
      <?php if (Auth::can('hapus')): ?><form method="post" action="<?= e($m['base']) ?>/<?= (int)$r['id'] ?>/delete" data-confirm="Hapus surat ini?"><input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>"><button class="ico-btn ico-del" title="Hapus">&#128465;</button></form><?php endif ?></td></tr>
  <?php endforeach ?>
  <?php if (!$pg['rows']): ?><tr><td colspan="9" class="empty">Tidak ada data.</td></tr><?php endif ?>
  </tbody></table></div>
  <?php require APP_ROOT . '/views/partials/pagination.php'; ?>
</div>
