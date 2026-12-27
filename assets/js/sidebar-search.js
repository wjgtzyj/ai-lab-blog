/* 侧边栏搜索入口：回车统一进入站内 /search/ 结果页（由表单原生提交与 pjax.js 接管）。
   本文件只负责输入框周边交互（清空按钮、手动外部搜索链接状态），不再自带第二套搜索算法。 */
(function () {
  var ENGINES = {
    bing: 'https://www.bing.com/search?q=',
    baidu: 'https://www.baidu.com/s?wd=',
    google: 'https://www.google.com/search?q='
  };

  function syncClear(input) {
    var clear = document.getElementById('sideSearchClear');
    if (clear) clear.hidden = !input.value.trim();
  }

  function updateWebLinks(query) {
    document.querySelectorAll('#side-search .side-web-btn').forEach(function (link) {
      var base = ENGINES[link.getAttribute('data-engine')];
      if (!base) return;
      if (query) {
        link.href = base + encodeURIComponent(query);
        link.classList.add('ready');
        link.removeAttribute('aria-disabled');
      } else {
        link.href = '#';
        link.classList.remove('ready');
        link.setAttribute('aria-disabled', 'true');
      }
    });
  }

  document.addEventListener('input', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;
    syncClear(target);
    updateWebLinks(target.value.trim());
  });

  document.addEventListener('keydown', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      target.value = '';
      syncClear(target);
      updateWebLinks('');
      return;
    }
    // Enter 不在这里拦截或打开任何外部网站：交给 <form id="sideSearchForm"> 提交与 pjax.js 统一处理。
  });

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var clear = target.closest('#sideSearchClear');
    if (clear) {
      var input = document.getElementById('sideSearchInput');
      if (input) {
        input.value = '';
        syncClear(input);
        updateWebLinks('');
        input.focus();
      }
      return;
    }

    // 空关键词时点击外部按钮只聚焦输入框，不跳转也不滚回页首
    var webBtn = target.closest('.side-web-btn');
    if (webBtn && !webBtn.classList.contains('ready')) {
      e.preventDefault();
      var searchInput = document.getElementById('sideSearchInput');
      if (searchInput) searchInput.focus();
    }
  });
})();
