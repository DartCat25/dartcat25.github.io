/* Метод половинного деления.
   Файл самодостаточен: текст, схема параметров, конфиг графика и алгоритм. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 200;

  Opt.register({
    id: 'half',
    label: '2.1 Половинное деление',
    doc: 'dims/half.md',

    //вид графика: кривая f(x) на отрезке из параметров
    plot: {
      kind: 'curve1d',
      samples: 480,
      pad: 0.12,
      legend: [
        { tone: 'band',    label: 'отрезок локализации' },
        { tone: 'discard', label: 'отброшенная часть' },
        { tone: 'probe',   label: 'пробы' },
        { tone: 'path',    label: 'путь поиска' },
        { tone: 'result',  label: 'минимум' }
      ]
    },

    //схема управляющей панели
    params: [
      { id: 'a0',  label: 'a₀ (начало)',  type: 'number', step: 0.1 },
      { id: 'b0',  label: 'b₀ (конец)',   type: 'number', step: 0.1 },
      { id: 'eps', label: 'ε (точность)', type: 'number', step: 0.001, min: 0 },
      { id: 'discard', label: 'показывать отброшенные части', type: 'checkbox', value: true }
    ],

    validate: function (p) { return Opt.util.checkInterval(p); },

    run: function (ctx) {
      var f = ctx.f, p = ctx.p, plot = ctx.plot;

      var a = p.a0, b = p.b0, k = 0;
      var w0 = b - a;
      var estimates = [[(a + b) / 2, f((a + b) / 2)]];

      while (b - a > p.eps && k < MAX_ITER) {
        var x1 = a + 0.25 * (b - a);
        var x2 = b - 0.25 * (b - a);
        var f1 = f(x1), f2 = f(x2);
        var progress = 1 - (b - a) / w0;

        plot.band(a, b, 'band', { progress: progress });
        plot.dot(x1, f1, 'probe', { progress: progress });
        plot.dot(x2, f2, 'probe', { progress: progress });

        var cut;
        if (f1 < f2)      { cut = [x2, b]; b = x2; }
        else if (f1 > f2) { cut = [a, x1]; a = x1; }
        else              { cut = [x1, x2]; a = x1; b = x2; }

        if (p.discard) plot.band(cut[0], cut[1], 'discard', { progress: progress });

        k++;
        var m = (a + b) / 2;
        estimates.push([m, f(m)]);
      }

      var x = (a + b) / 2;
      var fx = f(x);

      plot.trace(estimates, 'path');
      plot.result(x, fx);

      var d = Opt.util.digits(p.eps);
      var dd = Math.max(5, d);

      return {
        x: x, fx: fx, n: k,
        summary: [
          ['x*', Opt.util.num(x, dd)],
          ['f(x*)', Opt.util.num(fx, dd)],
          ['итераций', k],
          ['вычислений f', 2 * k],
          ['[a, b]', '[' + Opt.util.num(a, d) + '; ' + Opt.util.num(b, d) + ']']
        ]
      };
    }
  });
})(window);
