/* settings.js — настройки отрисовки линий уровня.
   Шестерёнка в шапке открывает выпадающий блок; значения общие для всех
   методов на плоскости и применяются при следующей отрисовке графика. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var E = Opt.dom.E;

  var ITEMS = [
    {
      id: 'levels', label: 'линии уровня', type: 'select', value: 'auto',
      options: [
        { value: 'auto', label: 'авто' },
        { value: 'even', label: 'равномерно' },
        { value: 'log',  label: 'гуще у минимума' }
      ]
    },
    {
      id: 'contours', label: 'число линий', type: 'number', value: 22,
      min: 2, max: 80, step: 1
    }
  ];

  var values = {};
  ITEMS.forEach(function (item) { values[item.id] = item.value; });

  function init(onChange) {
    var btn = document.getElementById('settings-btn');
    var menu = document.getElementById('settings-menu');
    if (!btn || !menu) return;

    menu.innerHTML = '';
    ITEMS.forEach(function (item) {
      var control;
      if (item.type === 'select') {
        control = E('select', {
          id: 'set-' + item.id,
          onchange: function () {
            values[item.id] = control.value;
            if (onChange) onChange();
          }
        }, item.options.map(function (o) {
          return E('option', {
            value: o.value,
            selected: String(o.value) === String(values[item.id]) ? 'selected' : null
          }, o.label);
        }));
      } else {
        control = E('input', {
          id: 'set-' + item.id,
          type: 'number',
          value: values[item.id],
          min: item.min,
          max: item.max,
          step: item.step,
          onchange: function () {
            var v = parseFloat(control.value);
            if (isFinite(v)) {
              v = Math.max(item.min, Math.min(item.max, Math.round(v)));
              values[item.id] = v;
              control.value = v;
              if (onChange) onChange();
            } else {
              control.value = values[item.id];
            }
          }
        });
      }

      menu.append(E('div', { class: 'settings-item raised' },
        E('label', { class: 'settings-label', for: 'set-' + item.id }, item.label),
        control));
    });

    function setOpen(open) {
      menu.hidden = !open;
      btn.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(menu.hidden);
    });

    menu.addEventListener('click', function (e) { e.stopPropagation(); });

    document.addEventListener('click', function () {
      if (!menu.hidden) setOpen(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) setOpen(false);
    });

    setOpen(false);
  }

  Opt.settings = { values: values, init: init };
})(window);
