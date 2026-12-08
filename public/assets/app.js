document.querySelectorAll('.nav-toggle').forEach(b => b.addEventListener('click', () => b.parentElement.classList.toggle('open')));
const sb = document.getElementById('sidebar');
document.getElementById('collapseBtn')?.addEventListener('click', () => document.body.classList.toggle('side-hidden'));
document.getElementById('themeBtn')?.addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('theme', t);
});
document.querySelectorAll('form[data-confirm]').forEach(f => f.addEventListener('submit', e => { if (!confirm(f.dataset.confirm)) e.preventDefault(); }));
