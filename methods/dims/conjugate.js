/* Метод сопряжённых градиентов (Флетчер — Ривс).
   Направление спуска: S⁰ = −∇f(X⁰), Sᵏ = −∇f(Xᵏ) + βₖ₋₁Sᵏ⁻¹,
   коэффициент β считается по формуле (2.7) — без матрицы вторых
   производных, поэтому метод годится и для неквадратичных функций. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 500;
  var DX = 1e-5;

  Opt.register({
    id: 'conjugate',
    label: '2.8 Сопряжённые градиенты',
    doc: 'dims/conjugate.md',
    defaults: 'field',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',  label: 'линии уровня' },
        { tone: 'probe',  label: 'точки итераций' },
        { tone: 'path',   label: 'путь спуска' },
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
      if (!isFinite(f(x, y))) throw new Error('функция не определена в начальной точке');

      var tol = Math.max(p.eps / 10, 1e-9);
      var g = Opt.util.grad(f, x, y, DX);
      var g2 = g[0] * g[0] + g[1] * g[1];
      if (!isFinite(g2)) throw new Error('не удалось вычислить производные — проверьте формулу');

      var s = [-g[0], -g[1]];
      var path = [[x, y]];
      var n = 0, beta = 0, h = 0;

      plot.dot(x, y, 'probe', { progress: 0, symbol: 'circle-open', size: 8 });

      while (n < MAX_ITER && g2 > p.eps) {
        var r = Opt.util.lineMin(f, x, y, s, p.step, tol);
        if (!r.ok) break;

        x = r.x; y = r.y; h = r.h;
        path.push([x, y]);
        n++;

        var gn = Opt.util.grad(f, x, y, DX);
        var gn2 = gn[0] * gn[0] + gn[1] * gn[1];
        if (!isFinite(gn2)) throw new Error('не удалось вычислить производные — проверьте формулу');

        beta = gn2 > 0 ? gn2 / g2 : 0;

        //(2.7): β = ‖∇f(Xᵏ)‖² / ‖∇f(Xᵏ⁻¹)‖²
        s = [-gn[0] + beta * s[0], -gn[1] + beta * s[1]];

        //если направление перестало быть спусковым — сброс на антиградиент
        if (s[0] * gn[0] + s[1] * gn[1] >= 0) {
          s = [-gn[0], -gn[1]];
          beta = 0;
        }

        g = gn;
        g2 = gn2;
      }

      var fx = f(x, y);
      if (!isFinite(fx)) throw new Error('функция стала неопределённой — проверьте её область определения');

      var pts = Opt.util.thin(path, 400);
      plot.trace(pts, 'path');
      pts.forEach(function (q, i) {
        if (i === 0) return;
        plot.dot(q[0], q[1], 'probe', {
          progress: i / Math.max(1, pts.length - 1),
          size: 4.5
        });
      });
      plot.result(x, y);

      var d = Opt.util.digits(p.eps);
      var dd = Math.max(5, d);

      return {
        x: x, y: y, fx: fx, n: n,
        summary: [
          ['X*', '(' + Opt.util.num(x, dd) + '; ' + Opt.util.num(y, dd) + ')'],
          ['f(X*)', Opt.util.num(fx, dd)],
          ['итераций', n],
          ['‖∇f(X*)‖', Opt.util.num(Math.sqrt(g2), d)],
          ['β последняя', Opt.util.num(beta, d)]
        ]
      };
    }
  });
})(window);
