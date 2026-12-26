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

  // 复制 + 提示。剪贴板接口有时会一直不返回（比如不是真人点击触发），
  // 所以 1 秒后不管成没成功都先给个提示，保证点了有反应。
  function copyWithFeedback(text, okMsg, failMsg) {
    var settled = false;
    function done(ok) {
      if (settled) return;
      settled = true;
      showToast(ok ? okMsg : failMsg);
    }
    try {
      copy(text).then(function () { done(true); }, function () { done(false); });
    } catch (e) {
      done(false);
    }
    setTimeout(function () { done(false); }, 1000);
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
    weibo.className = 'share-btn';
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
