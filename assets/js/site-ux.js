/* 两个小交互：
   1) 点「点此写邮件」时把邮箱复制到剪贴板并给出提示
      —— 有些电脑没装邮件客户端，点 mailto 链接没有任何反应，容易以为链接坏了。
   2) 文章页正文末尾自动加一行「复制链接 / 微博」分享按钮。
   事件全部用委托，PJAX 跳转后不用重新绑定。 */
(function () {
  function showToast(msg) {
    var old = document.getElementById('siteToast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.id = 'siteToast';
    t.className = 'site-toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { t.remove(); }, 320);
    }, 2800);
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (e) {
        reject(e);
      }
      ta.remove();
    });
  }

  // 复制 + 提示。剪贴板接口偶尔会因权限确认弹窗延迟返回：
  // 放宽到 3.5 秒，且超时不直接断言失败，给中性提示避免「实际复制成功却提示失败」误导读者。
  function copyWithFeedback(text, okMsg, failMsg) {
    var settled = false;
    function done(ok, isTimeout) {
      if (settled) return;
      settled = true;
      if (ok) showToast(okMsg);
      else if (isTimeout) showToast('若浏览器弹出了复制权限请求请点允许，或直接复制地址栏链接粘贴');
      else showToast(failMsg);
    }
    try {
      copy(text).then(function () { done(true); }, function () { done(false); });
    } catch (e) {
      done(false);
    }
    setTimeout(function () { done(false, true); }, 3500);
  }

  // ---------- 文章页分享按钮 ----------
  function injectShare() {
    var content = document.querySelector('.post-single .post-content');
    if (!content || document.querySelector('.post-share')) return;

    var url = location.href;
    var titleEl = document.querySelector('.post-single .post-title') || document.querySelector('h1');
    var title = (titleEl ? titleEl.textContent : document.title).trim();

    var box = document.createElement('div');
    box.className = 'post-share';

    var label = document.createElement('span');
    label.className = 'post-share-label';
    label.textContent = '分享这篇：';
    box.appendChild(label);

    // 手机等支持系统原生分享的浏览器：提供「📤 分享」一键调起系统分享面板（直达微信/QQ等）
    if (typeof navigator.share === 'function') {
      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'share-btn share-btn-primary';
      shareBtn.textContent = '📤 分享';
      shareBtn.addEventListener('click', function () {
        navigator.share({ title: title, text: title, url: url }).catch(function (err) {
          if (err && err.name === 'AbortError') return; // 用户自己取消分享，不弹提示打扰
          showToast('系统分享未打开，可点「复制链接」粘贴到微信或聊天窗口');
        });
      });
      box.appendChild(shareBtn);
    }

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'share-btn';
    copyBtn.textContent = '🔗 复制链接';
    copyBtn.addEventListener('click', function () {
      copyWithFeedback(
        url,
        '链接已复制，可以粘贴到微信、微博或聊天窗口',
        '自动复制没成功，请手动复制地址栏里的链接'
      );
    });
    box.appendChild(copyBtn);

    var weibo = document.createElement('a');
    weibo.className = 'share-btn share-btn-secondary';
    weibo.target = '_blank';
    weibo.rel = 'noopener noreferrer';
    weibo.textContent = '微博';
    weibo.href = 'https://service.weibo.com/share/share.php?url=' + encodeURIComponent(url) +
      '&title=' + encodeURIComponent(title);
    box.appendChild(weibo);

    content.parentNode.insertBefore(box, content.nextSibling);
  }

  // ---------- 邮箱：点击时复制地址 + 提示 ----------
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a.js-email') : null;
    if (!a) return;
    var u = a.getAttribute('data-u');
    var d = a.getAttribute('data-d');
    if (!u || !d) return;
    var email = u + '@' + d;
    // 不拦截默认行为：有邮件客户端的照常打开，没有的也不会卡住
    copyWithFeedback(
      email,
      '邮箱已复制：' + email + '（也试了打开邮件客户端）',
      '邮箱：' + email + '（请手动复制）'
    );
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectShare);
  } else {
    injectShare();
  }
  document.addEventListener('pjax:loaded', injectShare);
})();


/* 手机折叠菜单配套小交互（纯按钮 + hidden 面板，不碰主题 details 样式）：
   1) 脚本就绪后给 <html> 加 mm-ready，才收起顶栏重复的文字链接（无 JS 时保留原顶栏入口）；
   2) 点按钮展开/收起；点面板内链接、面板外区域或按 Esc 自动收起；
   3) PJAX 前进后退/切页后收起面板并同步高亮当前页。 */
(function () {
  document.documentElement.classList.add('mm-ready');

  function setOpen(open) {
    var panel = document.getElementById('mobileMenuPanel');
    var btn = document.getElementById('mobileMenuBtn');
    if (!panel || !btn) return;
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncActive() {
    var panel = document.getElementById('mobileMenuPanel');
    if (!panel) return;
    var path = location.pathname.replace(/\/+$/, '') || '/';
    panel.querySelectorAll('a[href]').forEach(function (a) {
      var u;
      try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
      var ap = u.pathname.replace(/\/+$/, '') || '/';
      var on = false;
      if (a.closest('.mm-cat-list')) {
        if (ap === path) {
          on = true;
        } else {
          // 文章页：直接读正文信息栏的分类链接判断，不依赖桌面侧栏是否渲染了分类卡（长文侧栏已改为本文目录）
          on = false;
          document.querySelectorAll('.post-single .post-meta a.post-category[href]').forEach(function (catA) {
            try {
              var cu = new URL(catA.getAttribute('href'), location.href);
              var cp = cu.pathname.replace(/\/+$/, '') || '/';
              if (cp === ap) on = true;
            } catch (e) {}
          });
        }
      } else {
        on = (ap === path);
      }
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var panel = document.getElementById('mobileMenuPanel');
    if (!panel) return;
    if (target.closest('#mobileMenuBtn')) {
      setOpen(panel.hidden);
      return;
    }
    if (panel.hidden) return;
    if (target.closest('#mobileMenuPanel a')) {
      setOpen(false);
      return;
    }
    if (!target.closest('#mobileMenu')) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    var panel = document.getElementById('mobileMenuPanel');
    if (e.key === 'Escape' && panel && !panel.hidden) {
      setOpen(false);
      var btn = document.getElementById('mobileMenuBtn');
      if (btn) btn.focus();
    }
  });

  function onNav() {
    setOpen(false);
    syncActive();
  }
  document.addEventListener('pjax:loaded', onNav);
  window.addEventListener('popstate', function () { setTimeout(onNav, 0); });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncActive);
  } else {
    syncActive();
  }
})();
