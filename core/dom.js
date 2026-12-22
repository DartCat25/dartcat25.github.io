//dom.js — минимальные помощники для сборки DOM.
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  /**
   * E(tag, props, ...kids) — создать элемент.
   * props: class, html, onclick/on* — обработчики событий, остальное — атрибуты.
   * Значения null/false пропускаются.
   */
  function E(tag, props) {
    var n = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    });

    for (var i = 2; i < arguments.length; i++) {
      var kids = arguments[i];
      if (kids == null || kids === false) continue;
      if (!Array.isArray(kids)) kids = [kids];
      kids.forEach(function (kid) {
        if (kid == null || kid === false) return;
        n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
      });
    }
    return n;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  Opt.dom = { E: E, esc: esc };
})(window);
