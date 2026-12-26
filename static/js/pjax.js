/* 轻量 PJAX：站内跳转不整页刷新，让背景音乐连续播放 */
(function () {
  if (!window.history || !window.fetch || !window.DOMParser) return;

  var layout = document.querySelector('.site-layout');
  if (!layout) return;

  var main = layout.querySelector('.main');
  var sidebar = layout.querySelector('.sidebar');
  var loading = false;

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

  function updateHeaderActive(url) {
    document.querySelectorAll('.header .menu a[href]').forEach(function (a) {
      var aurl;
      try { aurl = new URL(a.href, location.href); } catch (e) { return; }
      var active = aurl.pathname === url.pathname ||
        (aurl.pathname !== '/' && url.pathname.indexOf(aurl.pathname) === 0);
      a.classList.toggle('active', active);
    });
  }

  function runScripts(container, newDoc) {
    // 按页面里原来的先后顺序挨个执行：外链脚本要等它加载、执行完，
    // 再跑排在后面的内联脚本。
    // （2026-12-26 修：原来是把脚本一个个塞回页面就完事，内联脚本会抢在外链脚本
    //   加载完之前执行。文章页的 Artalk 初始化一看 `typeof Artalk === 'undefined'`
    //   就直接 return，于是第一次通过 PJAX 点进文章时不出现留言框，刷新才正常。）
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

  async function load(url, push) {
    if (loading) return;
    loading = true;
    setLoading(true);

    try {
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
      updateHeaderActive(url);
      window.scrollTo(0, 0);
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
    if (decoded === 'top') {
      history.replaceState(null, null, ' ');
    } else {
      history.pushState(null, null, '#' + id);
    }
  });

  window.addEventListener('popstate', function () {
    load(new URL(location.href), false);
  });

  hydrateEmails(document);
})();