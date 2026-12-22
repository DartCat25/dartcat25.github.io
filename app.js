/* app.js — сборка приложения раздела.
   Каркас лежит в dims.html и vario.html; здесь только то, что зависит от метода:
   список тем, панель параметров, график и текст. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var E = Opt.dom.E;

  //реестр методов: файл метода вызывает Opt.register({...})
  Opt.methods = {};
  Opt.register = function (def) {
    if (!def || !def.id) throw new Error('метод без id');
    Opt.methods[def.id] = def;
  };

  var state = { id: null, method: null, plot: null };

  function $(id) { return document.getElementById(id); }

  //---------------------------- темы ----------------------------

  function buildTopics() {
    var host = $('topics');
    host.innerHTML = '';

    (Opt.manifest || []).forEach(function (entry) {
      host.append(E('a', {
        href: '#' + entry.id,
        class: 'side-item raised',
        'data-id': entry.id,
        onclick: function (e) {
          e.preventDefault();
          select(entry.id);
        }
      }, entry.label));
    });
  }

  function setActive(id) {
    var items = document.querySelectorAll('#topics .side-item');
    Array.prototype.forEach.call(items, function (a) {
      a.classList.toggle('active', a.getAttribute('data-id') === id);
    });
  }

  //-------------------------- выбор темы -------------------------

  function select(id) {
    var entry = (Opt.manifest || []).filter(function (m) { return m.id === id; })[0];
    if (!entry) return;

    state.id = entry.id;
    state.method = null;
    //незавершённый клик по графику от прошлой темы не должен применяться
    if (clickTimer) { clearTimeout(clickTimer); clickTimer = 0; }
    setActive(entry.id);
    document.title = entry.label + ' — Методы оптимизации';

    if (location.hash !== '#' + entry.id) {
      try { history.replaceState(null, '', '#' + entry.id); } catch (e) {
        //file://
      }
    }

    loadMethod(entry).then(function (method) {
      if (state.id !== entry.id) return;   //пока грузились, выбрали другую тему
      state.method = method;
      var defaults = method.defaults ? (Opt.tasks[method.defaults] || Opt.task) : Opt.task;
      Opt.Panel.build($('params'), method, defaults, run);
      run();
      loadDoc(method, entry);
      if (Opt.Assignment) Opt.Assignment.show(method.id);
    }).catch(function (err) {
      if (state.id !== entry.id) return;
      fail(err);
    });
  }

  function loadMethod(entry) {
    if (Opt.methods[entry.id]) return Promise.resolve(Opt.methods[entry.id]);

    var src = new URL('methods/' + entry.file, location.href).href;
    return Opt.load.script(src).then(function () {
      var method = Opt.methods[entry.id];
      if (!method) throw new Error('файл ' + entry.file + ' не зарегистрировал метод «' + entry.id + '»');
      return method;
    });
  }

  //--------------------------- расчёт ---------------------------

  var CLICK_DELAY = 350;   //столько ждём, не придёт ли второй клик
  var clickTimer = 0;

  /* Клик по графику задаёт начальную точку X⁰. Работает только там, где
     есть поля x0/y0 (методы на плоскости); у одномерных методов их нет.

     Двойной щелчок для Plotly — это жест «вернуть исходный масштаб», точку
     он двигать не должен. Поэтому одиночный клик применяем с задержкой:
     если за это время пришёл второй клик, ожидание отменяется. */
  function onPlotClick(ev) {
    var xField = $('p-x0'), yField = $('p-y0');
    if (!xField || !yField) return;

    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = 0;
      return;
    }

    var x = ev && ev.xvals && ev.xvals[0];
    var y = ev && ev.yvals && ev.yvals[0];
    if (!isFinite(x) || !isFinite(y)) return;

    clickTimer = setTimeout(function () {
      clickTimer = 0;
      setPoint(Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4);
    }, CLICK_DELAY);
  }

  /* Обработчик вешаем заново после каждой отрисовки: Plotly.react может
     потерять слушателей, а накопить их дважды нельзя. */
  function bindPlotClick() {
    var gd = $('plot');
    if (!gd || typeof gd.on !== 'function') return;
    if (typeof gd.removeAllListeners === 'function') gd.removeAllListeners('plotly_click');
    gd.on('plotly_click', onPlotClick);
  }

  function setPoint(x, y) {
    $('p-x0').value = x;
    $('p-y0').value = y;
    run();
  }

  function run() {
    var method = state.method;
    if (!method) return;

    var out = $('out');
    var read = Opt.Panel.read($('params'), method.params);
    if (read.error) { showError(out, read.error); return; }

    var p = read.values;

    //Задачу на плоскости метод собирает из введённой формулы.
    var f = Opt.task.f;
    if (method.makeFunction) {
      var made = method.makeFunction(p);
      if (!made || made.error) {
        showError(out, (made && made.error) || 'не удалось разобрать формулу функции');
        return;
      }
      f = made.f;
    }

    if (method.validate) {
      var problem = method.validate(p);
      if (problem) { showError(out, problem); return; }
    }

    if (!state.plot) state.plot = new Opt.Plot($('plot'), $('plot-legend'));
    var plot = state.plot;

    try {
      plot.setup(method.plot, { f: f, p: p });
      var result = method.run({ f: f, p: p, plot: plot }) || {};
      plot.commit();
      showResult(out, result);
    } catch (err) {
      plot.commit();
      showError(out, err && err.message ? err.message : 'ошибка расчёта');
    }

    bindPlotClick();
  }

  function showResult(out, result) {
    out.innerHTML = '';

    var rows = result.summary;
    if (!rows) {
      rows = [
        ['x*', Opt.util.num(result.x)],
        ['f(x*)', Opt.util.num(result.fx)],
        ['итераций', result.n]
      ];
    }

    rows.forEach(function (row) {
      out.append(E('div', { class: 'out-row' },
        E('span', { class: 'out-key' }, row[0]),
        E('span', { class: 'out-val' }, String(row[1]))));
    });
  }

  function showError(out, message) {
    out.innerHTML = '';
    out.append(E('span', { class: 'out-err' }, message));
  }

  function fail(err) {
    var msg = err && err.message ? err.message : String(err);
    if ($('out')) showError($('out'), msg);
    var doc = $('doc');
    if (doc) {
      doc.innerHTML = '';
      doc.append(E('p', { class: 'doc-note' }, 'Не удалось открыть метод: ' + msg));
    }
  }

  //---------------------------- текст ----------------------------

  function loadDoc(method, entry) {
    var host = $('doc');
    var name = method.doc || (entry.id + '.md');
    var url = new URL('methods/' + name, location.href).href;

    if (host.getAttribute('data-doc') === url) return;
    host.setAttribute('data-doc', url);
    host.innerHTML = '';
    host.append(E('p', { class: 'doc-note' }, 'Загрузка текста…'));

    Opt.load.text(url).then(function (md) {
      if (host.getAttribute('data-doc') !== url) return;
      host.innerHTML = Opt.markdown.render(md, url);
    }).catch(function (err) {
      if (host.getAttribute('data-doc') !== url) return;
      host.removeAttribute('data-doc');   //разрешаем повторить загрузку
      host.innerHTML = '';
      host.append(
        E('p', { class: 'doc-note' },
          'Текст метода не загрузился (' + (err.message || err) + '). ',
          'Файл ' + name + ' читается через fetch, поэтому страница должна быть открыта ' +
          'по HTTP — например, «python -m http.server» в корне проекта.'),
        E('p', { class: 'doc-note' },
          'На GitHub Pages текст загрузится обычным образом.')
      );
    });
  }

  //---------------------------- запуск ---------------------------

  function init() {
    if (!Opt.manifest || !Opt.manifest.length) {
      fail(new Error('список тем пуст (methods/<раздел>/manifest.js)'));
      return;
    }

    buildTopics();
    $('reload').addEventListener('click', function () { location.reload(); });
    if (Opt.settings && $('settings-btn')) Opt.settings.init(run);
    if (Opt.Assignment) Opt.Assignment.init();

    var start = (location.hash || '').replace(/^#/, '');
    var known = Opt.manifest.some(function (m) { return m.id === start; });
    select(known ? start : Opt.manifest[0].id);

    window.addEventListener('resize', function () {
      if (state.plot) state.plot.resize();
    });

    window.addEventListener('hashchange', function () {
      var id = (location.hash || '').replace(/^#/, '');
      if (id && id !== state.id) select(id);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
