//Метод Фибоначчи.
(function (root) {
  'use strict';

  var Opt = root.Opt;

  //Числа Фибоначчи из книги: F0 = F1 = 1.
  function fibSequence(lastIndex) {
    var F = [1, 1];
    while (F.length <= lastIndex) F.push(F[F.length - 1] + F[F.length - 2]);
    return F;
  }

  Opt.register({
    id: 'fibonacci',
    label: '2.3 Метод Фибоначчи',
    doc: 'dims/fibonacci.md',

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
        id: 'n', label: 'N итераций (пусто — авто)', type: 'number',
        step: 1, min: 3, max: 90, optional: true, value: ''
      },
      { id: 'discard', label: 'показывать отброшенные части', type: 'checkbox', value: true }
    ],

    validate: function (p) {
      var problem = Opt.util.checkInterval(p);
      if (problem) return problem;
      if (p.n != null && (!isFinite(p.n) || p.n < 3 || p.n > 90)) {
        return 'N должно быть числом от 3 до 90 (или оставьте поле пустым)';
      }
      return null;
    },

    run: function (ctx) {
      var f = ctx.f, p = ctx.p, plot = ctx.plot;

      var a = p.a0, b = p.b0;
      var L0 = b - a;

      //N: наименьшее, при котором отрезок гарантированно сжимается до ε
      var F = [1, 1];
      while (F[F.length - 1] < L0 / p.eps && F.length < 100) {
        F.push(F[F.length - 1] + F[F.length - 2]);
      }
      var N = F.length - 1;

      if (p.n != null) {
        N = Math.round(p.n);
        F = fibSequence(N);
      }

      var r0 = F[N - 1] / F[N];
      var x1 = b - r0 * (b - a);
      var x2 = a + r0 * (b - a);
      var f1 = f(x1), f2 = f(x2);

      var estimates = [[(a + b) / 2, f((a + b) / 2)]];
      plot.dot(x1, f1, 'probe', { progress: 0 });
      plot.dot(x2, f2, 'probe', { progress: 0 });

      var k = 0;
      var evals = 2;
      var nudged = false;

      while (b - a > p.eps && k < N - 1) {
        var progress = 1 - (b - a) / L0;

        /* Последний шаг метода вырожден: обе точки попадают в середину
           отрезка. Заменяем их двумя близкими точками, чтобы отрезок
           действительно сжался до ε, а не остался длиной 2ε. */
        if (x2 - x1 < 1e-12) {
          if (nudged) break;
          nudged = true;
          var mid = (a + b) / 2;
          var delta = (b - a) * 1e-3;
          x1 = mid - delta; x2 = mid + delta;
          f1 = f(x1); f2 = f(x2);
          evals += 2;
          plot.dot(x1, f1, 'probe', { progress: Math.max(progress, 0.999) });
          plot.dot(x2, f2, 'probe', { progress: Math.max(progress, 0.999) });
        }

        plot.band(a, b, 'band', { progress: progress });

        var needNew, bestX, bestF;

        if (f1 < f2) {
          if (p.discard) plot.band(x2, b, 'discard', { progress: progress });
          b = x2;
          x2 = x1; f2 = f1;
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

        if (k < N - 1 && b - a > p.eps) {
          var r = F[N - k - 1] / F[N - k];
          if (needNew === 'x1') {
            x1 = b - r * (b - a); f1 = f(x1);
            plot.dot(x1, f1, 'probe', { progress: progress });
          } else {
            x2 = a + r * (b - a); f2 = f(x2);
            plot.dot(x2, f2, 'probe', { progress: progress });
          }
          evals++;
        }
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
          ['N (оценка)', N],
          ['вычислений f', evals],
          ['[a, b]', '[' + Opt.util.num(a, d) + '; ' + Opt.util.num(b, d) + ']']
        ]
      };
    }
  });
})(window);
