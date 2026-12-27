/* 轻量 PJAX：站内跳转不整页刷新，让背景音乐连续播放 */
(function () {
  if (!window.history || !window.fetch || !window.DOMParser) return;

  var layout = document.querySelector('.site-layout');
  if (!layout) return;

  var main = layout.querySelector('.main');
  var sidebar = layout.querySelector('.sidebar');
  var loading = false;
  var currentMainPathname = location.pathname;

  // 离开当前页面前，把当前滚动位置写进这条历史记录的 state，供跨页后退/前进恢复位置
  function saveCurrentScroll() {
    try {
      var st = (history.state && typeof history.state === 'object') ? history.state : {};
      var next = {};
      for (var k in st) {
        if (Object.prototype.hasOwnProperty.call(st, k)) next[k] = st[k];
      }
      next.pjaxY = window.scrollY;
      history.replaceState(next, '', location.href);
    } catch (err) {}
  }

  function scrollWindowTo(y) {
    try {
      window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    } catch (e) {
      window.scrollTo(0, y);
    }
  }

  function scrollElementTo(el) {
    try {
      el.scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch (e) {
      el.scrollIntoView();
    }
  }

  function hydrateEmails(root) {
    root.querySelectorAll('a.js-email').forEach(function (a) {
      if (a.getAttribute('data-ready') === '1') return;
      var u = a.getAttribute('data-u');
      var d = a.getAttribute('data-d');
      if (!u || !d) return;
      var email = u + '@' + d;
      a.href = 'mailto:' + email;
      // 页面上不显示邮箱地址本身（少招垃圾邮件），鼠标悬停时提示里能看到
      a.textContent = '点此写邮件';
      a.title = '发邮件联系：' + email;
      a.setAttribute('data-ready', '1');
    });
  }

  function getEligibleUrl(link, event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return null;
    }
    if (link.target && link.target !== '_self') return null;
    if (link.hasAttribute('download')) return null;

    var href = link.getAttribute('href');
    if (!href || href.charAt(0) === '#') return null;
    if (/^(mailto:|tel:|javascript:)/i.test(href)) return null;

    var url;
    try {
      url = new URL(link.href, location.href);
    } catch (e) {
      return null;
    }

    if (url.origin !== location.origin) return null;
    if (url.pathname === location.pathname && url.search === location.search) return null;
    if (/\.(?:xml|json|rss|atom|mp3|m4a|jpg|jpeg|png|gif|svg|webp|ico|pdf|zip)$/i.test(url.pathname)) return null;

    return url;
  }

  function setLoading(on) {
    document.documentElement.classList.toggle('pjax-loading', on);
  }

  function normalizeMenuPath(p) {
    if (!p) return '/';
    return p.length > 1 ? p.replace(/\/+$/, '') : '/';
  }

  function updateHeaderActive(url) {
    var targetPath = normalizeMenuPath(url.pathname);
    document.querySelectorAll('.header .menu a[href]').forEach(function (a) {
      var aurl;
      try { aurl = new URL(a.href, location.href); } catch (e) { return; }
      // 与 header.html 服务端规则一致：精确匹配当前路径，active 放在内部 <span> 上
      var active = aurl.origin === location.origin && normalizeMenuPath(aurl.pathname) === targetPath;
      var span = a.querySelector('span');
      if (span) {
        span.classList.toggle('active', active);
        a.classList.remove('active');
      } else {
        a.classList.toggle('active', active);
      }
    });
  }

  function runScripts(container, newDoc) {
    // 按页面里原来的先后顺序挨个执行：外链脚本要等它加载、执行完，
    // 再跑排在后面的内联脚本。
    var chain = Promise.resolve();

    container.querySelectorAll('script').forEach(function (oldScript) {
      chain = chain.then(function () {
        return new Promise(function (resolve) {
          var s = document.createElement('script');
          Array.prototype.forEach.call(oldScript.attributes, function (attr) {
            s.setAttribute(attr.name, attr.value);
          });
          if (oldScript.src) {
            s.async = false;
            s.addEventListener('load', resolve);
            s.addEventListener('error', resolve);
            oldScript.parentNode.replaceChild(s, oldScript);
          } else {
            s.textContent = oldScript.textContent;
            oldScript.parentNode.replaceChild(s, oldScript);
            resolve();
          }
        });
      });
    });

    chain.then(function () {
      // 搜索页的 fastsearch 脚本在 head 里，通过 PJAX 进入搜索页时需要重新执行一次
      if (container.querySelector('#searchInput')) {
        var searchScript = newDoc.querySelector('head script[src*="/assets/js/search"]');
        if (searchScript) {
          var sc = document.createElement('script');
          Array.prototype.forEach.call(searchScript.attributes, function (attr) {
            sc.setAttribute(attr.name, attr.value);
          });
          document.body.appendChild(sc);
        }
      }
    });
  }

  async function load(url, push, popState) {
    if (loading) return;
    loading = true;
    setLoading(true);

    try {
      var savedY = null;
      if (push) {
        saveCurrentScroll();
      } else if (popState && typeof popState.pjaxY === 'number') {
        savedY = popState.pjaxY;
      }

      var res = await fetch(url.href, { headers: { 'X-PJAX': 'true' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var html = await res.text();
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var newMain = doc.querySelector('.site-layout .main');
      var newSidebar = doc.querySelector('.site-layout .sidebar');
      if (!newMain) throw new Error('missing main');

      document.title = doc.title;

      var newCanonical = doc.querySelector('link[rel="canonical"]');
      var curCanonical = document.querySelector('link[rel="canonical"]');
      if (newCanonical && curCanonical) curCanonical.setAttribute('href', newCanonical.getAttribute('href'));

      var newDesc = doc.querySelector('meta[name="description"]');
      var curDesc = document.querySelector('meta[name="description"]');
      if (newDesc && curDesc) curDesc.setAttribute('content', newDesc.getAttribute('content'));

      main.innerHTML = newMain.innerHTML;
      document.body.className = doc.body.className || '';
      document.body.classList.remove('sidebar-open');
      if (newSidebar) {
        var side = newSidebar.cloneNode(true);
        if (sidebar) {
          sidebar.replaceWith(side);
        } else {
          layout.appendChild(side);
        }
        sidebar = side;
      }

      hydrateEmails(main);
      hydrateEmails(sidebar || document);
      runScripts(main, doc);

      if (push) history.pushState({ pjax: true }, '', url.href);
      currentMainPathname = url.pathname;
      updateHeaderActive(url);

      var hashId = '';
      if (url.hash) {
        try { hashId = decodeURIComponent(url.hash.slice(1)); } catch (e) { hashId = url.hash.slice(1); }
      }

      function restoreScroll() {
        if (!push && savedY !== null) {
          scrollWindowTo(savedY);
          return;
        }
        if (hashId) {
          var targetEl = document.getElementById(hashId);
          if (targetEl) {
            scrollElementTo(targetEl);
            return;
          }
        }
        scrollWindowTo(0);
      }

      restoreScroll();
      requestAnimationFrame(function () {
        requestAnimationFrame(restoreScroll);
      });
      document.dispatchEvent(new CustomEvent('pjax:loaded'));
    } catch (err) {
      window.location.href = url.href;
      return;
    } finally {
      loading = false;
      setLoading(false);
    }
  }

  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    var url = getEligibleUrl(link, e);
    if (!url) return;
    e.preventDefault();
    load(url, true);
  });

  // PJAX 替换正文后，主题原本绑在旧页面目录链接上的锚点跳转监听会失效；
  // 这里用事件委托统一处理目录等站内 # 锚点（首次加载时主题已处理则跳过）。
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;
    var href = link.getAttribute('href');
    if (!href || href.charAt(0) !== '#' || href.length < 2) return;

    var id = href.slice(1);
    var decoded;
    try {
      decoded = decodeURIComponent(id);
    } catch (err) {
      decoded = id;
    }
    var target = document.getElementById(decoded);
    if (!target) return;

    saveCurrentScroll();
    e.preventDefault();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      target.scrollIntoView();
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
    var baseUrl = location.pathname + location.search;
    if (decoded === 'top') {
      history.replaceState({ pjax: true, pjaxY: 0 }, '', baseUrl);
    } else {
      history.pushState({ pjax: true }, '', baseUrl + '#' + id);
    }
  });

  window.addEventListener('popstate', function (e) {
    // 同页（pathname 未变，只是目录 hash 或搜索页 ?q= 变化）：
    // 不拉取 HTML、不替换正文 DOM、不改滚动，交给浏览器原生同文档历史滚动恢复。
    // 这样评论区、正在播放的音乐与视口位置都原样保留。
    if (location.pathname === currentMainPathname) {
      return;
    }
    // 跨页后退/前进：走 PJAX 加载，并恢复该历史条目离开时的滚动位置（优先于 URL hash）
    load(new URL(location.href), false, e.state);
  });

  // 统一站内搜索表单提交：侧栏 #sideSearchForm 与 404 页 #nfSearch 共用。
  // 白名单严格限定这两个表单 id，绝不拦截评论等其他任何表单。
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.matches || !form.matches('form#sideSearchForm, form#nfSearch')) return;
    e.preventDefault();

    var input = form.querySelector('input[name="q"]');
    var query = input ? input.value.trim() : '';
    if (!query) {
      if (input) input.focus();
      return;
    }

    var actionUrl;
    try {
      actionUrl = new URL(form.getAttribute('action') || '/search/', location.href);
    } catch (err) {
      actionUrl = new URL('/search/', location.href);
    }
    var targetUrl = new URL(actionUrl.pathname, location.origin);
    targetUrl.searchParams.set('q', query);

    // 已经停留在搜索页：直接把关键词交给本页搜索框，由搜索页桥接同步地址栏，不重拉页面
    if (location.pathname.replace(/\/+$/, '') === targetUrl.pathname.replace(/\/+$/, '')) {
      var searchInput = document.getElementById('searchInput');
      if (searchInput) {
        var tries = 0;
        function fillLocal() {
          if (!document.body.contains(searchInput)) return;
          tries += 1;
          searchInput.value = query;
          if (!searchInput.disabled) {
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
          } else if (tries < 100) {
            setTimeout(fillLocal, 60);
          }
        }
        fillLocal();
        return;
      }
    }

    load(targetUrl, true);
  });

  hydrateEmails(document);
})();
