//load.js — загрузка внешних файлов: скриптов методов и markdown-текста.
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  var scripts = new Map();
  var texts = new Map();

  //Подключить скрипт и дождаться его выполнения. Повторный вызов вернёт тот же промис.
  function script(src) {
    if (scripts.has(src)) return scripts.get(src);

    var p = new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = function () { resolve(src); };
      el.onerror = function () {
        scripts.delete(src);
        reject(new Error('не удалось загрузить ' + src));
      };
      document.head.append(el);
    });

    scripts.set(src, p);
    return p;
  }

  //Прочитать текст по URL. Работает только при открытии по HTTP(S).
  function text(url) {
    if (texts.has(url)) return texts.get(url);

    var p = fetch(url, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    });

    //неудачную попытку не кешируем, чтобы можно было повторить
    texts.set(url, p.catch(function (err) {
      texts.delete(url);
      throw err;
    }));

    return texts.get(url);
  }

  Opt.load = { script: script, text: text };
})(window);
