//Метод «золотого» сечения.
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 300;
  var SHARE = (3 - Math.sqrt(5)) / 2;   //≈ 0,381966 — «золотая» доля от конца отрезка

  Opt.register({
    id: 'golden',
    label: '2.2 «Золотое» сечение',
    doc: 'dims/golden.md',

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

    params: [
      { id: 'a0',  label: 'a₀ (начало)',  type: 'number', step: 0.1 },
      { id: 'b0',  label: 'b₀ (конец)',   type: 'number', step: 0.1 },
      { id: 'eps', label: 'ε (точность)', type: 'number', step: 0.001, min: 0 },
      {
        id: 'pick', label: 'результат', type: 'select', value: 'mid',
        options: [
          { value: 'mid',  label: 'середина отрезка' },
          { value: 'best', label: 'лучшая проба' }
        ]
      },
      { id: 'discard', label: 'показывать отброшенные части', type: 'checkbox', value: true }
    ],

    validate: function (p) { return Opt.util.checkInterval(p); },

    run: function (ctx) {
      var f = ctx.f, p = ctx.p, plot = ctx.plot;

      var a = p.a0, b = p.b0, k = 0;
      var w0 = b - a;

      var x1 = a + SHARE * (b - a);
      var x2 = b - SHARE * (b - a);
      var f1 = f(x1), f2 = f(x2);

      var bestX = x1, bestF = f1;
      if (f2 < bestF) { bestX = x2; bestF = f2; }

      var estimates = [[(a + b) / 2, f((a + b) / 2)]];

      plot.dot(x1, f1, 'probe', { progress: 0 });
      plot.dot(x2, f2, 'probe', { progress: 0 });

      while (b - a > p.eps && k < MAX_ITER) {
        var progress = 1 - (b - a) / w0;
        plot.band(a, b, 'band', { progress: progress });

        var needNew;

        if (f1 < f2) {
          if (p.discard) plot.band(x2, b, 'discard', { progress: progress });
          b = x2;
          x2 = x1; f2 = f1;          //точка переходит по наследству
          bestX = x2; bestF = f2;
          needNew = 'x1';
        } else {
          if (p.discard) plot.band(a, x1, 'discard', { progress: progress });
          a = x1;
          x1 = x2; f1 = f2;
          bestX = x1; bestF = f1;
          needNew = 'x2';
        }

        k++;
        estimates.push([bestX, bestF]);

        //новая точка нужна только если поиск продолжается
        if (b - a > p.eps && k < MAX_ITER) {
          if (needNew === 'x1') {
            x1 = a + SHARE * (b - a); f1 = f(x1);
            plot.dot(x1, f1, 'probe', { progress: progress });
          } else {
            x2 = b - SHARE * (b - a); f2 = f(x2);
            plot.dot(x2, f2, 'probe', { progress: progress });
          }
        }
      }

      var x = p.pick === 'best' ? bestX : (a + b) / 2;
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
          ['вычислений f', k === 0 ? 2 : k + 1],
          ['[a, b]', '[' + Opt.util.num(a, d) + '; ' + Opt.util.num(b, d) + ']']
        ]
      };
    }
  });
})(window);
