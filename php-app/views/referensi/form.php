<div class="card"><form method="post" class="stack" action="/referensi/<?= e($type) ?><?= $row ? '/' . (int)$row['id'] : '' ?>">
  <input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>">
  <div class="form-grid">
  <?php foreach ($c['fields'] as $f => $label): ?>
    <label><?= e($label) ?><input name="<?= e($f) ?>" value="<?= e((string)($old[$f] ?? '')) ?>" maxlength="150" required>
      <?php if (isset($err[$f])): ?><span class="field-err"><?= e($err[$f]) ?></span><?php endif ?></label>
  <?php endforeach ?>
  </div><p><button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="/referensi/<?= e($type) ?>">Batal</a></p>
</form></div>
