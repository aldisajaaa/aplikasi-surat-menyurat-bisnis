<?php /** @var array $pg */ ?>
<div class="pager"><span>Showing <?= $pg['from'] ?> to <?= $pg['to'] ?> of <?= $pg['total'] ?> entries</span>
  <nav>
    <?php if ($pg['page'] > 1): ?><a href="<?= e(qs(['page' => $pg['page'] - 1])) ?>">Previous</a><?php else: ?><span class="dis">Previous</span><?php endif ?>
    <?php for ($i = 1; $i <= $pg['pages']; $i++): ?><a class="<?= $i === $pg['page'] ? 'cur' : '' ?>" href="<?= e(qs(['page' => $i])) ?>"><?= $i ?></a><?php endfor ?>
    <?php if ($pg['page'] < $pg['pages']): ?><a href="<?= e(qs(['page' => $pg['page'] + 1])) ?>">Next</a><?php else: ?><span class="dis">Next</span><?php endif ?>
  </nav></div>
