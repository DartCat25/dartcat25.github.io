/* Покоординатный спуск Гаусса — Зейделя.
   На каждой итерации по очереди ищется минимум вдоль осей x₁ и x₂;
   направления не меняются, поэтому метод прост, но на оврагах сходится
   медленно. Критерий останова — сдвиг точки за итерацию. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 2000;

  Opt.register({
    id: 'gauss',
    label: '2.4 Гаусс — Зейдель',
    doc: 'dims/gauss.md',
    defaults: 'field',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',  label: 'линии уровня' },
        { tone: 'path',   label: 'путь покоординатного спуска' },
        { tone: 'probe',  label: 'начальная точка' },
        { tone: 'result', label: 'минимум' }
      ]
    },

    params: [
      { id: 'expr', label: 'f(x₁, x₂) =', type: 'text',
        hint: 'переменные x1, x2; sin, cos, exp, ln, sqrt, ^' },
      { id: 'x0', label: 'x₁⁰ (начало)', type: 'number', step: 0.1 },
      { id: 'y0', label: 'x₂⁰ (начало)', type: 'number', step: 0.1 },
      { id: 'eps', label: 'ε (точность)', type: 'number', step: 0.0001, min: 0 },
      { id: 'step', label: 'шаг поиска', type: 'number', step: 0.01, min: 0 }
    ],

    makeFunction: function (p) { return Opt.expr.compile(p.expr); },

    validate: function (p) { return Opt.util.check2d(p) || Opt.util.checkStep(p); },

    run: function (ctx) {
      var f = ctx.f, p = ctx.p, plot = ctx.plot;

      var x = p.x0, y = p.y0;
      var fx = f(x, y);
      if (!isFinite(fx)) throw new Error('функция не определена в начальной точке');

      /* Поиск вдоль оси точнее критерия останова, иначе сдвиг за итерацию
         становится малым из-за грубого одномерного поиска. */
      var tol = Math.max(p.eps / 10, 1e-9);
      var path = [[x, y]];
      var n = 0, last = 0;

      plot.dot(x, y, 'probe', { progress: 0, symbol: 'circle-open', size: 8 });

      while (n < MAX_ITER) {
        var sx = x, sy = y;

        //спуск по очереди вдоль оси x₁, затем вдоль оси x₂
        for (var i = 0; i < 2; i++) {
          var dir = i === 0 ? [1, 0] : [0, 1];
          var r = Opt.util.lineMin(f, x, y, dir, p.step, tol);
          if (r.ok) {
            var moved = Math.abs(r.x - x) + Math.abs(r.y - y);
            if (moved > 1e-12) {
              x = r.x; y = r.y; fx = r.fx;
              path.push([x, y]);
            }
          }
        }

        var dx = x - sx, dy = y - sy;
        last = Math.sqrt(dx * dx + dy * dy);
        n++;
        if (last <= p.eps) break;
      }

      if (!isFinite(fx)) {
        throw new Error('функция стала неопределённой — проверьте её область определения');
      }

      plot.trace(Opt.util.thin(path, 400), 'path', { width: 1.8, markers: 3.5 });
      plot.result(x, y);

      var d = Opt.util.digits(p.eps);
      var dd = Math.max(5, d);

      return {
        x: x, y: y, fx: fx, n: n,
        summary: [
          ['X*', '(' + Opt.util.num(x, dd) + '; ' + Opt.util.num(y, dd) + ')'],
          ['f(X*)', Opt.util.num(fx, dd)],
          ['итераций', n],
          ['‖Xᵏ⁺¹ − Xᵏ‖', Opt.util.num(last, d)]
        ]
      };
    }
  });
})(window);
