//3.1. Аналитическое решение уравнения Эйлера.
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  Opt.register({
    id: 'euler-analytical',
    label: '3.1 Уравнение Эйлера (аналитика)',
    doc: 'vario/euler-analytical.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',   label: 'экстремаль' },
        { tone: 'result', label: 'граничные точки' }
      ]
    },

    params: [
      {
        id: 'variant', label: 'вариант', type: 'select', value: 'ex1',
        options: V.variants.map(function (v) {
          return { value: v.id, label: v.label };
        })
      }
    ],

    validate: function (p) {
      return V.byId(p.variant) ? null : 'вариант не найден';
    },

    run: function (ctx) {
      var p = ctx.p, plot = ctx.plot;
      var v = V.byId(p.variant);

      plot.spec.domain = function () { return [v.t0, v.t1]; };

      var n = 240;
      v.comps.forEach(function (c) {
        var pts = [];
        for (var i = 0; i <= n; i++) {
          var t = v.t0 + (v.t1 - v.t0) * i / n;
          pts.push([t, c.analytic(t)]);
        }
        plot.trace(pts, 'path', { width: 2.4, markers: false });
        plot.dot(v.t0, c.analytic(v.t0), 'result', { symbol: 'circle-open', size: 9 });
        plot.dot(v.t1, c.analytic(v.t1), 'result', { symbol: 'circle-open', size: 9 });
        plot.label(v.t1, c.analytic(v.t1),
          c.name + '(t)', { xanchor: 'right', yanchor: 'bottom' });
      });

      var J = V.Janalytic(v);

      return {
        x: v.t1, fx: v.comps[0].analytic(v.t1), n: 0,
        summary: [
          ['вариант', v.label],
          ['формула', v.formula],
          ['J[x*]', Opt.util.num(J, 6)],
          ['тип экстремума', 'минимум']
        ]
      };
    }
  });
})(window);