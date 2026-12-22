/* panel.js — сборка управляющей панели по схеме параметров метода.
   Схема задаётся в файле метода, поэтому у разных методов панель разная. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var E = Opt.dom.E;

  //defaults — значения по умолчанию, если параметр их не задаёт (обычно задача).
  function build(host, method, defaults, onRun) {
    host.innerHTML = '';
    host.append(E('h3', null, method.paramsTitle || 'Параметры поиска'));

    var table = E('table', { class: 'ptable' }, E('tbody'));
    var toggles = [];
    var texts = [];

    (method.params || []).forEach(function (p) {
      if (p.type === 'checkbox') { toggles.push(p); return; }
      if (p.type === 'text') { texts.push(p); return; }

      var value = p.value != null ? p.value
        : (defaults && defaults[p.id] != null ? defaults[p.id] : '');

      var control;
      if (p.type === 'select') {
        control = E('select', { id: 'p-' + p.id, 'data-p': p.id },
          (p.options || []).map(function (o) {
            return E('option', {
              value: o.value,
              selected: String(o.value) === String(value) ? 'selected' : null
            }, o.label);
          }));
      } else {
        control = E('input', {
          id: 'p-' + p.id,
          'data-p': p.id,
          type: 'number',
          value: value,
          step: p.step == null ? 'any' : p.step,
          min: p.min == null ? null : p.min,
          max: p.max == null ? null : p.max
        });
      }

      table.append(E('tr', null, E('td', null, p.label), E('td', null, control)));
    });

    /* Формулу задачи выводим отдельной строкой над таблицей: она длинная
       и в узкую колонку параметров не влезает. */
    texts.forEach(function (p) {
      var value = p.value != null ? p.value
        : (defaults && defaults[p.id] != null ? defaults[p.id] : '');

      host.append(E('label', { class: 'text-param' },
        E('span', { class: 'text-param-label' }, p.label),
        E('input', {
          id: 'p-' + p.id,
          'data-p': p.id,
          type: 'text',
          value: value,
          spellcheck: 'false',
          autocomplete: 'off'
        }),
        p.hint ? E('span', { class: 'param-hint' }, p.hint) : null));
    });

    host.append(table);

    toggles.forEach(function (p) {
      host.append(E('label', { class: 'check-row' },
        E('input', {
          type: 'checkbox',
          'data-p': p.id,
          checked: p.value === false ? null : 'checked'
        }),
        p.label));
    });

    host.append(E('button', {
      class: 'btn raised',
      type: 'button',
      onclick: onRun
    }, method.runLabel || 'Рассчитать'));

    host.append(E('div', { class: 'result recessed', id: 'out' }, '—'));
  }

  //Прочитать значения панели. Возвращает {values, error}.
  function read(host, params) {
    var values = {};
    var bad = [];

    (params || []).forEach(function (p) {
      var el = host.querySelector('[data-p="' + p.id + '"]');
      if (!el) return;

      if (p.type === 'checkbox') { values[p.id] = el.checked; return; }
      if (p.type === 'text') { values[p.id] = el.value; return; }
      if (p.type === 'select') { values[p.id] = el.value; return; }

      if (p.optional && el.value.trim() === '') { values[p.id] = null; return; }

      var v = parseFloat(el.value);
      if (!isFinite(v)) bad.push(p.label || p.id);
      values[p.id] = v;
    });

    return {
      values: values,
      error: bad.length ? 'проверьте поля: ' + bad.join(', ') : null
    };
  }

  Opt.Panel = { build: build, read: read };
})(window);
