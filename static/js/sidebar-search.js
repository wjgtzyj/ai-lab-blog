/* 侧边栏搜索：输入即显示站内结果，按回车或点按钮搜全网 */
(function () {
  var ENGINES = {
    bing: 'https://www.bing.com/search?q=',
    baidu: 'https://www.baidu.com/s?wd=',
    google: 'https://www.google.com/search?q='
  };

  var indexCache = null;
  var indexLoading = null;
  var queryVersion = 0;

  function norm(value) {
    return String(value || '').toLowerCase();
  }

  function loadIndex(url) {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexLoading) return indexLoading;

    indexLoading = fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        indexCache = Array.isArray(data) ? data : [];
        indexLoading = null;
        return indexCache;
      })
      .catch(function (err) {
        indexLoading = null;
        throw err;
      });

    return indexLoading;
  }

  function scoreDoc(doc, terms, query) {
    var title = norm(doc.title);
    var tags = norm((doc.tags || []).join(' '));
    var content = norm(doc.summary + ' ' + doc.content);
    var score = 0;

    for (var i = 0; i < terms.length; i++) {
      var term = terms[i];
      var hit = 0;
      if (title.indexOf(term) !== -1) hit += 12;
      if (tags.indexOf(term) !== -1) hit += 5;
      if (content.indexOf(term) !== -1) hit += 1;
      if (!hit) return 0;
      score += hit;
    }

    if (title.indexOf(query) !== -1) score += 8;
    return score;
  }

  function searchDocs(docs, query) {
    var terms = norm(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];

    return docs
      .map(function (doc) {
        return { doc: doc, score: scoreDoc(doc, terms, norm(query)) };
      })
      .filter(function (item) {
        return item.score > 0;
      })
      .sort(function (a, b) {
        return b.score - a.score;
      })
      .map(function (item) {
        return item.doc;
      });
  }

  function snippetOf(doc) {
    var text = String(doc.summary || doc.content || '')
      .replace(/[#>*_`~\-\[\]()!]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text.length > 54 ? text.slice(0, 54) + '…' : text;
  }

  function updateWebLinks(card, query) {
    card.querySelectorAll('.side-web-btn').forEach(function (link) {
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

  function renderResults(list, docs, query) {
    list.replaceChildren();

    if (!docs.length) {
      var empty = document.createElement('li');
      empty.className = 'side-search-empty';
      empty.textContent = '站内没找到相关文章，按回车用 Bing 搜全网';
      list.appendChild(empty);
      return;
    }

    docs.forEach(function (doc) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.className = 'side-search-item';
      a.href = doc.permalink;

      var title = document.createElement('span');
      title.className = 'side-search-item-title';
      title.textContent = doc.title;

      var snippet = document.createElement('span');
      snippet.className = 'side-search-item-snippet';
      snippet.textContent = snippetOf(doc);

      a.appendChild(title);
      if (snippet.textContent) a.appendChild(snippet);
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function update(query) {
    var card = document.getElementById('side-search');
    if (!card) return;

    var list = document.getElementById('sideSearchResults');
    var hint = document.getElementById('sideSearchHint');
    var clear = document.getElementById('sideSearchClear');
    if (!list) return;

    function setHint(text, show) {
      if (!hint) return;
      hint.textContent = text || '';
      hint.hidden = !show;
    }

    queryVersion += 1;
    var version = queryVersion;
    var indexUrl = card.getAttribute('data-index');

    if (clear) clear.hidden = !query;
    updateWebLinks(card, query);

    if (!query) {
      list.hidden = true;
      list.replaceChildren();
      setHint('', false);
      return;
    }

    setHint('', false);

    if (!indexUrl) {
      setHint('搜索索引地址缺失，可按回车用 Bing 搜全网', true);
      return;
    }

    loadIndex(indexUrl)
      .then(function (docs) {
        if (version !== queryVersion) return;
        var input = document.getElementById('sideSearchInput');
        if (!input || input.value.trim() !== query) return;

        var results = searchDocs(docs, query);
        list.hidden = false;
        renderResults(list, results, query);
        setHint('', false);
      })
      .catch(function (err) {
        if (version !== queryVersion) return;
        console.error(err);
        list.hidden = true;
        setHint('搜索索引加载失败，可按回车用 Bing 搜全网', true);
      });
  }

  document.addEventListener('input', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;
    update(target.value.trim());
  });

  document.addEventListener('keydown', function (e) {
    var target = e.target;
    if (!target || target.id !== 'sideSearchInput') return;

    if (e.key === 'Escape') {
      target.value = '';
      update('');
      return;
    }

    if (e.key === 'Enter') {
      var query = target.value.trim();
      if (!query) return;
      e.preventDefault();
      window.open(ENGINES.bing + encodeURIComponent(query), '_blank', 'noopener');
    }
  });

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var clear = target.closest('#sideSearchClear');
    if (clear) {
      var input = document.getElementById('sideSearchInput');
      if (input) {
        input.value = '';
        update('');
        input.focus();
      }
      return;
    }

    var webBtn = target.closest('.side-web-btn');
    if (webBtn && !webBtn.classList.contains('ready')) {
      e.preventDefault();
      var searchInput = document.getElementById('sideSearchInput');
      if (searchInput) searchInput.focus();
    }
  });
})();