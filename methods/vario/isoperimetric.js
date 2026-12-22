//3.1. Изопериметрическая задача (пример 4).
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  function solveLambda(a, A) {
    function f(lam) {
      return 2 * lam * Math.asin(a / lam);
    }
    var lo = a * (1 + 1e-12);
    var hi = Math.max(a * 2, A);
    var guard = 0;
    while (f(hi) > A && guard < 60) {
      hi *= 2;
      guard++;
    }
    for (var i = 0; i < 100; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) > A) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  Opt.register({
    id: 'isoperimetric',
    label: '3.1 Изопериметрическая задача',
    doc: 'vario/isoperimetric.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',   label: 'экстремаль (дуга окружности)' },
        { tone: 'result', label: 'граничные точки' }
      ]
    },

    params: [
      { id: 'a', label: 'a', type: 'number', step: 0.1, value: 1 },
      { id: 'A', label: 'A (длина дуги)', type: 'number', step: 0.1, value: 3 }
    ],

    validate: function (p) {
      if (!isFinite(p.a) || !(p.a > 0)) return 'a должно быть положительным';
      if (!isFinite(p.A)) return 'задайте A';
      if (p.A <= 2 * p.a) return 'A должно быть больше 2a';
      if (p.A >= Math.PI * p.a) return 'A должно быть меньше πa (дуга не более полуокружности)';
      return null;
    },

    run: function (ctx) {
      var p = ctx.p, plot = ctx.plot;
      var a = p.a, A = p.A;

      plot.spec.domain = function () { return [-a, a]; };

      var lam = solveLambda(a, A);
      var C2 = Math.sqrt(lam * lam - a * a);

      function xfun(t) {
        var v = lam * lam - t * t;
        if (v < 0) v = 0;
        return Math.sqrt(v) - C2;
      }

      var n = 240;
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var t = -a + 2 * a * i / n;
        pts.push([t, xfun(t)]);
      }
      plot.trace(pts, 'path', { width: 2.4, markers: false });

      plot.dot(-a, 0, 'result', { symbol: 'circle-open', size: 9 });
      plot.dot(a, 0, 'result', { symbol: 'circle-open', size: 9 });

      plot.label(a, 0, 'x(t)', { xanchor: 'right', yanchor: 'bottom' });

      var J = V.simpson(function (t) { return xfun(t); }, -a, a, 400);

      return {
        x: a, fx: 0, n: 0,
        summary: [
          ['λ', Opt.util.num(lam, 6)],
          ['C₂', Opt.util.num(C2, 6)],
          ['J = ∫x dt', Opt.util.num(J, 6)],
          ['a', Opt.util.num(a, 6)],
          ['A', Opt.util.num(A, 6)]
        ]
      };
    }
  });
})(window);