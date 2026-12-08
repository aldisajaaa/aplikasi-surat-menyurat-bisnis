<div class="card">
  <?php $addUrl = '/pengguna/create'; $canAdd = true; require APP_ROOT . '/views/partials/table_tools.php'; ?>
  <table class="tbl"><thead><tr><th>No.</th><th>Nama</th><th>Username</th><th>Peran</th><th class="aksi">Aksi</th></tr></thead><tbody>
  <?php foreach ($pg['rows'] as $i => $r): ?><tr><td><?= $pg['from'] + $i ?>.</td><td><?= e($r['nama']) ?></td><td><?= e($r['username']) ?></td><td><?= e(Pengguna::ROLES[$r['role']] ?? $r['role']) ?></td>
    <td class="aksi"><a class="ico-btn ico-edit" href="/pengguna/<?= (int)$r['id'] ?>/edit" title="Ubah">&#9998;</a>
      <form method="post" action="/pengguna/<?= (int)$r['id'] ?>/delete" data-confirm="Hapus pengguna ini?"><input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>"><button class="ico-btn ico-del" title="Hapus">&#128465;</button></form></td></tr>
  <?php endforeach ?>
  <?php if (!$pg['rows']): ?><tr><td colspan="5" class="empty">Tidak ada data.</td></tr><?php endif ?>
  </tbody></table>
  <?php require APP_ROOT . '/views/partials/pagination.php'; ?>
</div>
