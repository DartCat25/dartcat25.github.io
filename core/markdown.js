/* markdown.js — компактный markdown для текста пособия.
   Поддерживает: заголовки, абзацы, списки, цитаты, картинки с подписями,
   ссылки, **жирный**, *курсив*, `код` и формулы LaTeX ($...$, $$...$$).
   Относительные ссылки и картинки разрешаются относительно URL самого .md. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var esc = Opt.dom.esc;

  function render(src, baseUrl) {
    var store = [];
    var put = function (tex, display) {
      store.push({ tex: tex, display: display });
      return '\u0000' + (store.length - 1) + '\u0000';
    };

    //формулы прячем до экранирования, чтобы не портить обратные слэши
    var s = String(src)
      .replace(/\r\n/g, '\n')
      .replace(/\$\$([\s\S]+?)\$\$/g, function (_, t) { return put(t, true); })
      .replace(/\$([^$\n]+?)\$/g, function (_, t) { return put(t, false); });

    s = esc(s);

    function resolve(href) {
      if (!baseUrl) return href;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)) return href;
      try { return new URL(href, baseUrl).href; } catch (e) { return href; }
    }

    function image(alt, src) {
      return '<img src="' + resolve(src) + '" alt="' + alt + '" loading="lazy">';
    }

    function inline(t) {
      return t
        .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, href) { return image(alt, href); })
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
          return '<a href="' + resolve(href) + '">' + label + '</a>';
        })
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+?)`/g, '<code>$1</code>');
    }

    var html = s.split(/\n{2,}/).map(function (block) {
      block = block.trim();
      if (!block) return '';

      //картинка отдельным блоком — с подписью из alt
      var fig = block.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (fig) {
        return '<figure>' + image(fig[1], fig[2]) +
          (fig[1] ? '<figcaption>' + inline(fig[1]) + '</figcaption>' : '') +
          '</figure>';
      }

      var h = block.match(/^(#{1,6})\s+([\s\S]*)$/);
      if (h) {
        var lvl = Math.min(h[1].length + 1, 6);
        return '<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>';
      }

      if (/^-\s+/.test(block)) {
        return '<ul>' + block.split('\n').filter(function (l) { return /^-\s+/.test(l); })
          .map(function (l) { return '<li>' + inline(l.replace(/^-\s+/, '')) + '</li>'; })
          .join('') + '</ul>';
      }

      if (/^\d+\.\s+/.test(block)) {
        var lines = block.split('\n').filter(function (l) { return /^\d+\.\s+/.test(l); });
        var start = parseInt(lines[0], 10);
        return '<ol' + (start > 1 ? ' start="' + start + '"' : '') + '>' +
          lines.map(function (l) { return '<li>' + inline(l.replace(/^\d+\.\s+/, '')) + '</li>'; })
            .join('') + '</ol>';
      }

      if (/^>\s?/.test(block)) {
        return '<blockquote>' + block.split('\n')
          .map(function (l) { return inline(l.replace(/^>\s?/, '')); })
          .join(' ') + '</blockquote>';
      }

      return '<p>' + inline(block.replace(/\n/g, ' ')) + '</p>';
    }).join('');

    //возвращаем формулы на место
    return html.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      var m = store[+i];
      if (root.katex) {
        try {
          return root.katex.renderToString(m.tex, {
            displayMode: m.display,
            throwOnError: false,
            strict: false
          });
        } catch (e) { /*ниже — запасной вариант */ }
      }
      return '<span class="math">' + esc(m.tex) + '</span>';
    });
  }

  Opt.markdown = { render: render };
})(window);
