/* 侧边栏标签折叠：默认显示前 8 个，其余点“展开全部”再显示；用事件委托兼容 PJAX 替换侧边栏 */
(function () {
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.side-tags-toggle') : null;
    if (!btn) return;
    var section = btn.closest('.side-tags');
    if (!section) return;
    var open = !section.classList.contains('is-expanded');
    section.classList.toggle('is-expanded', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var text = btn.querySelector('.side-tags-toggle-text');
    if (text) {
      text.textContent = open
        ? (btn.getAttribute('data-expanded-text') || '收起')
        : (btn.getAttribute('data-collapsed-text') || '展开全部');
    }
  });
})();