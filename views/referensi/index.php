<div class="card">
  <?php $addUrl = "/referensi/$type/create"; $canAdd = true; require APP_ROOT . '/views/partials/table_tools.php'; ?>
  <table class="tbl"><thead><tr><th>No.</th>
    <?php foreach ($c['fields'] as $label): ?><th><?= e($label) ?></th><?php endforeach ?><th class="aksi">Aksi</th></tr></thead><tbody>
    <?php foreach ($pg['rows'] as $i => $r): ?><tr><td><?= $pg['from'] + $i ?>.</td>
      <?php foreach ($c['fields'] as $f => $_): ?><td><?= e($r[$f]) ?></td><?php endforeach ?>
      <td class="aksi"><a class="ico-btn ico-edit" href="/referensi/<?= e($type) ?>/<?= (int)$r['id'] ?>/edit" title="Ubah">&#9998;</a>
        <form method="post" action="/referensi/<?= e($type) ?>/<?= (int)$r['id'] ?>/delete" data-confirm="Hapus data ini?"><input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>"><button class="ico-btn ico-del" title="Hapus">&#128465;</button></form></td></tr>
    <?php endforeach ?>
    <?php if (!$pg['rows']): ?><tr><td colspan="<?= count($c['fields']) + 2 ?>" class="empty">Tidak ada data.</td></tr><?php endif ?>
  </tbody></table>
  <?php require APP_ROOT . '/views/partials/pagination.php'; ?>
</div>
