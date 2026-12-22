//3.3. Прямой метод локальных вариаций.
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  var ALLOWED = ['ex1', 'v8', 'v9'];

  function initLinear(v, nIntervals) {
    var x0 = null, x1 = null;
    v.comps[0].bcs.forEach(function (bc) {
      if (bc.der === 0) {
        if (bc.at === 'start') x0 = bc.val;
        else x1 = bc.val;
      }
    });
    var xs = [];
    for (var i = 0; i <= nIntervals; i++) {
      var s = i / nIntervals;
      xs.push(x0 + (x1 - x0) * s);
    }
    return xs;
  }

  function optimizeLocal(v, nIntervals) {
    var xs = initLinear(v, nIntervals);

    function Jof(x) {
      return V.Jpiecewise(v, x, nIntervals);
    }

    var h = 0.05; //шаг проб для построения параболы по x_i

    for (var sweep = 0; sweep < 80; sweep++) {
      var maxChange = 0;
      for (var i = 1; i < nIntervals; i++) {
        var old = xs[i];

        var xp = xs.slice(); xp[i] = old + h;
        var xm = xs.slice(); xm[i] = old - h;
        var x0 = xs.slice();

        var Jp = Jof(xp), Jm = Jof(xm), J0 = Jof(x0);
        var denom = Jp - 2 * J0 + Jm;
        if (Math.abs(denom) < 1e-14) continue;

        var step = -h * (Jp - Jm) / (2 * denom);
        var newVal = old + step;
        if (Math.abs(newVal - old) > maxChange) maxChange = Math.abs(newVal - old);
        xs[i] = newVal;
      }
      if (maxChange < 1e-10) break;
    }

    return { xs: xs, J: V.Jpiecewise(v, xs, nIntervals) };
  }

  Opt.register({
    id: 'local-variations',
    label: '3.3 Локальные вариации',
    doc: 'vario/local-variations.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',    label: 'ломаная xᵢ' },
        { tone: 'discard', label: 'аналитическое (пунктир)' }
      ]
    },

    params: [
      {
        id: 'variant', label: 'вариант', type: 'select', value: 'v8',
        options: ALLOWED.map(function (id) {
          var v = V.byId(id);
          return { value: id, label: v.label };
        })
      },
      {
        id: 'n', label: 'n (интервалов)', type: 'select', value: '3',
        options: [
          { value: '3', label: 'n = 3' },
          { value: '4', label: 'n = 4' },
          { value: '5', label: 'n = 5' }
        ]
      }
    ],

    validate: function (p) {
      if (ALLOWED.indexOf(p.variant) < 0) return 'вариант не поддержан в демо';
      var v = V.byId(p.variant);
      if (!v || v.comps.length !== 1 || v.comps[0].order !== 2) {
        return 'поддержаны только одномерные задачи 2-го порядка';
      }
      return null;
    },

    run: function (ctx) {
      var p = ctx.p, plot = ctx.plot;
      var v = V.byId(p.variant);
      var n = parseInt(p.n, 10);

      plot.spec.domain = function () { return [v.t0, v.t1]; };

      var res = optimizeLocal(v, n);
      var h = (v.t1 - v.t0) / n;

      var pts = res.xs.map(function (val, i) {
        return [v.t0 + i * h, val];
      });
      plot.trace(pts, 'path', { width: 2.4, markers: true, markerSize: 6 });

      var ptsA = [];
      for (var i = 0; i <= 200; i++) {
        var t = v.t0 + (v.t1 - v.t0) * i / 200;
        ptsA.push([t, v.comps[0].analytic(t)]);
      }
      plot.trace(ptsA, 'discard', { width: 1.5, dash: 'dash', markers: false });

      var maxErr = 0;
      for (var i2 = 0; i2 <= n; i2++) {
        var t2 = v.t0 + i2 * h;
        var e = Math.abs(res.xs[i2] - v.comps[0].analytic(t2));
        if (e > maxErr) maxErr = e;
      }

      return {
        x: v.t1, fx: res.xs[n], n: n,
        summary: [
          ['метод', 'локальные вариации'],
          ['вариант', v.label],
          ['n (интервалов)', n],
          ['J', Opt.util.num(res.J, 6)],
          ['макс. откл.', Opt.util.num(maxErr, 6)]
        ]
      };
    }
  });
})(window);