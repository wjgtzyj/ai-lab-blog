/* 侧边栏搜索入口：回车统一进入站内 /search.html 结果页（由表单原生提交与 pjax.js 接管）。
   本文件只负责输入框清空按钮与 Esc 清空，不含任何外部搜索引擎跳转或链接。 */
(function () {
  function syncClear(input) {
    var clear = document.getElementById('sideSearchClear');
    if (clear) clear.hidden = !input.value.trim();
  }

  document.addEventListener('input', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;
    syncClear(target);
  });

  document.addEventListener('keydown', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      target.value = '';
      syncClear(target);
    }
    // Enter 不在这里拦截或打开任何外部网站：交给 <form id="sideSearchForm"> 提交与 pjax.js 统一处理。
  });

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var clear = target.closest('#sideSearchClear');
    if (!clear) return;
    var input = document.getElementById('sideSearchInput');
    if (input) {
      input.value = '';
      syncClear(input);
      input.focus();
    }
  });
})();
