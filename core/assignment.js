/* assignment.js — блок «Вариант»: порядок выполнения работы из topics/
   и задание из таблицы методички. На расчёт и график не влияет. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var E = Opt.dom.E;

  var host = null;
  var input = null;
  var body = null;
  var variant = 1;
  var tableKey = null;
  var textKey = null;

  //Содержимое ячейки: markdown + LaTeX, переводы строк заданы через <br>.
  function cellHtml(text) {
    return String(text == null ? '' : text)
      .split(/<br\s*\/?>/i)
      .map(function (part) {
        var html = Opt.markdown.render(part);
        var p = html.match(/^<p>([\s\S]*)<\/p>$/);
        return p ? p[1] : html;
      })
      .join('<br>');
  }

  function render() {
    if (!host || !body) return;

    var table = tableKey && Opt.assignments && Opt.assignments.tables[tableKey];
    var text = textKey && Opt.assignmentTexts && Opt.assignmentTexts.blocks[textKey];
    if (!table && !text) {
      host.hidden = true;
      return;
    }

    body.innerHTML = '';

    if (text) {
      var task = E('div', { class: 'assign-task' });
      task.innerHTML = Opt.markdown.render(text);
      body.append(task);
    }

    renderTable(table);

    host.hidden = false;
  }

  function renderTable(table) {
    if (table) {
      var head = E('tr', null, table.columns.map(function (column) {
        return E('th', { html: cellHtml(column) });
      }));

      var row = table.rows[variant - 1] || [];
      var cells = E('tr', null, row.map(function (cell) {
        return E('td', { html: cellHtml(cell) });
      }));

      body.append(
        E('h2', { class: 'assign-head' }, 'Вариант', input),
        E('table', { class: 'assign-table' },
        E('thead', null, head),
        E('tbody', null, cells)));
    }
  }

  function setVariant(value) {
    var v = parseInt(value, 10);
    if (!isFinite(v)) v = variant;
    v = Math.max(1, Math.min(50, v));
    variant = v;
    if (input) input.value = v;
    render();
  }

  function init() {
    host = document.getElementById('assignment');
    if (!host || (!Opt.assignments && !Opt.assignmentTexts)) return;

    host.innerHTML = '';
    input = E('input', {
      id: 'assign-variant',
      class: 'assign-variant',
      type: 'number',
      min: 1,
      max: 50,
      step: 1,
      value: variant
    });
    body = E('div', { class: 'assign-body' });

    host.append(
      body
    );

    input.addEventListener('change', function () { setVariant(input.value); });
    host.hidden = true;
  }

  function show(methodId) {
    if (!host) return;
    tableKey = (Opt.assignments && Opt.assignments.byMethod[methodId]) || null;
    textKey = (Opt.assignmentTexts && Opt.assignmentTexts.byMethod[methodId]) || null;
    if (!tableKey && !textKey) {
      host.hidden = true;
      return;
    }
    render();
  }

  Opt.Assignment = { init: init, show: show };
})(window);
