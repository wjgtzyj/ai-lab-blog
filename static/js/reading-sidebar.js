/* 竖屏阅读文章时：默认收起侧边栏，右边缘小标签可随时展开/收起 */
(function () {
  var toggle = document.getElementById('readingSidebarToggle');
  if (!toggle) return;

  var icon = toggle.querySelector('.reading-sidebar-toggle-icon');
  var text = toggle.querySelector('.reading-sidebar-toggle-text');

  function setOpen(open) {
    document.body.classList.toggle('sidebar-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '收起侧边栏' : '展开侧边栏');
    toggle.title = open ? '收起侧边栏' : '展开侧边栏';
    if (icon) icon.textContent = open ? '×' : '‹';
    if (text) text.textContent = open ? '收起' : '侧栏';
  }

  toggle.addEventListener('click', function () {
    setOpen(!document.body.classList.contains('sidebar-open'));
  });

  document.addEventListener('click', function (e) {
    if (!document.body.classList.contains('sidebar-open')) return;
    var target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('#readingSidebarToggle') || target.closest('.sidebar')) return;
    setOpen(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setOpen(false);
  });

  document.addEventListener('pjax:loaded', function () {
    setOpen(false);
  });
})();