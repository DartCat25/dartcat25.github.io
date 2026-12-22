/* Метод Пауэлла — модифицированный покоординатный спуск.
   Итерация: спуск вдоль двух сопряжённых направлений, затем спуск
   вдоль общего смещения X̄ − X; первое направление заменяется новым. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 200;

  Opt.register({
    id: 'powell',
    label: '2.5 Покоординатный спуск Пауэлла',
    doc: 'dims/powell.md',
    defaults: 'field',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',  label: 'линии уровня' },
        { tone: 'step',   label: 'шаги вдоль направлений' },
        { tone: 'probe',  label: 'начальная точка' },
        { tone: 'path',   label: 'спуск вдоль нового направления' },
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

      /* Поиск вдоль направления точнее критерия останова, иначе
         «сдвиг меньше ε» наступает из-за грубого одномерного поиска. */
      var tol = Math.max(p.eps / 10, 1e-9);
      var dirs = [[1, 0], [0, 1]];
      var n = 0, last = 0;

      plot.dot(x, y, 'probe', { progress: 0, symbol: 'circle-open', size: 8 });

      while (n < MAX_ITER) {
        var sx = x, sy = y;

        //спуск по очереди вдоль обоих направлений
        for (var i = 0; i < dirs.length; i++) {
          var ox = x, oy = y;
          var r = Opt.util.lineMin(f, x, y, dirs[i], p.step, tol);
          if (r.ok) {
            var moved = Math.sqrt((r.x - ox) * (r.x - ox) + (r.y - oy) * (r.y - oy));
            //отладочная информация: только шаги, которые реально сдвинули точку
            if (moved > 1e-10) {
              plot.segment(ox, oy, r.x, r.y, 'step', {
                progress: n / (n + 8),
                width: 1.4,
                markers: 3
              });
            }
            x = r.x; y = r.y; fx = r.fx;
          }
        }

        var dx = x - sx, dy = y - sy;
        if (!(dx * dx + dy * dy > 0)) break;

        //спуск вдоль общего направления X̄ − X
        var c = Opt.util.lineMin(f, sx, sy, [dx, dy], p.step, tol);
        if (!c.ok) break;

        if (Math.sqrt((c.x - sx) * (c.x - sx) + (c.y - sy) * (c.y - sy)) > 1e-10) {
          plot.segment(sx, sy, c.x, c.y, 'path', {
            width: 2.0,
            markers: 4.5
          });
        }

        x = c.x; y = c.y; fx = c.fx;

        var nd = [x - sx, y - sy];
        var keep = dirs[1];
        var cross = Math.abs(keep[0] * nd[1] - keep[1] * nd[0]);
        var scale = Math.sqrt((keep[0] * keep[0] + keep[1] * keep[1]) *
                              (nd[0] * nd[0] + nd[1] * nd[1]));
        //почти параллельные направления бесполезны — возвращаемся к осям
        if (!(scale > 0) || cross < 0.05 * scale) dirs = [[1, 0], [0, 1]];
        else dirs = [keep, nd];

        last = Math.sqrt(nd[0] * nd[0] + nd[1] * nd[1]);
        n++;
        if (last <= p.eps) break;
      }

      if (!isFinite(fx)) {
        throw new Error('функция стала неопределённой — проверьте её область определения');
      }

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
