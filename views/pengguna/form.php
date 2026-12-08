<div class="card"><form method="post" class="stack" action="/pengguna<?= $row ? '/' . (int)$row['id'] : '' ?>">
  <input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>">
  <div class="form-grid">
    <label>Nama<input name="nama" value="<?= e((string)($old['nama'] ?? '')) ?>" required maxlength="100"><?php if (isset($err['nama'])): ?><span class="field-err"><?= e($err['nama']) ?></span><?php endif ?></label>
    <label>Username<input name="username" value="<?= e((string)($old['username'] ?? '')) ?>" required maxlength="30"><?php if (isset($err['username'])): ?><span class="field-err"><?= e($err['username']) ?></span><?php endif ?></label>
    <label>Peran<select name="role"><?php foreach (Pengguna::ROLES as $k => $l): ?><option value="<?= e($k) ?>"<?= ($old['role'] ?? 'staf') === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach ?></select><?php if (isset($err['role'])): ?><span class="field-err"><?= e($err['role']) ?></span><?php endif ?></label>
    <label>Sandi<?= $row ? ' (kosongkan bila tidak diubah)' : '' ?><input type="password" name="password" autocomplete="new-password"<?= $row ? '' : ' required' ?>><?php if (isset($err['password'])): ?><span class="field-err"><?= e($err['password']) ?></span><?php endif ?></label>
  </div><p><button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="/pengguna">Batal</a></p>
</form></div>
