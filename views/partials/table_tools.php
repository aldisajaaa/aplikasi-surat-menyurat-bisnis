<?php /** @var string $addUrl */ /** @var bool $canAdd */ ?>
<?php if (!empty($canAdd)): ?><a class="btn-add" href="<?= e($addUrl) ?>"><span class="plus">+</span><span class="lbl">Tambah</span></a><?php endif ?>
<form class="tools" method="get">
  <label class="filter">Filter: <input type="text" name="q" value="<?= e($_GET['q'] ?? '') ?>" placeholder="Type to filter..."></label>
  <?php foreach ($_GET as $k => $v): if (!in_array($k, ['q', 'per', 'page'], true) && is_string($v)): ?><input type="hidden" name="<?= e($k) ?>" value="<?= e($v) ?>"><?php endif; endforeach ?>
  <label class="show">Show: <select name="per" onchange="this.form.submit()"><?php foreach ([10, 25, 50] as $n): ?><option value="<?= $n ?>"<?= per_page() === $n ? ' selected' : '' ?>><?= $n ?></option><?php endforeach ?></select></label>
</form>
