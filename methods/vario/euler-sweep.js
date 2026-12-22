//3.2. Численное решение уравнения Эйлера: метод прогонки (конечные разности).
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  function sweepComponent(c, t0, t1, n) {
    var order = c.order;
    var m = order / 2;
    var h = (t1 - t0) / n;
    var N = n + 1;

    function zeroRow() { return new Array(N).fill(0); }
    var A = [], b = [];

    //граничные условия: берём der+2 узлов (но не больше N)
    c.bcs.forEach(function (bc) {
      var row = zeroRow();
      var count = Math.min(N, bc.der + 2);
      var nodes = [], idxs = [];
      if (bc.at === 'start') {
        for (var i = 0; i < count; i++) {
          nodes.push(t0 + i * h);
          idxs.push(i);
        }
        var w = V.fdWeights(nodes, t0, bc.der);
        for (var q = 0; q < idxs.length; q++) row[idxs[q]] += w[q];
      } else {
        var start = Math.max(0, n - (count - 1));
        for (var i2 = start; i2 <= n; i2++) {
          nodes.push(t0 + i2 * h);
          idxs.push(i2);
        }
        var w2 = V.fdWeights(nodes, t1, bc.der);
        for (var q2 = 0; q2 < idxs.length; q2++) row[idxs[q2]] += w2[q2];
      }
      A.push(row);
      b.push(bc.val);
    });

    //уравнение Эйлера во внутренних узлах
    for (var i = m; i <= n - m; i++) {
      var t = t0 + i * h;
      var lc = c.lin(t);
      var row = zeroRow();

      var nodes = [], idxs = [];
      for (var j = -m; j <= m; j++) {
        nodes.push(t0 + (i + j) * h);
        idxs.push(i + j);
      }

      for (var k = 0; k < lc.c.length; k++) {
        var coeff = lc.c[k];
        if (!coeff) continue;
        var w = V.fdWeights(nodes, t, k);
        for (var q = 0; q < idxs.length; q++) row[idxs[q]] += coeff * w[q];
      }
      A.push(row);
      b.push(lc.rhs);
    }

    if (A.length !== N) throw new Error('размер системы не совпал: ' + A.length + ' ≠ ' + N);

    //нормализуем строки — иначе масштабы O(1) и O(h^-order) дают ложную сингулярность
    for (var r = 0; r < N; r++) {
      var maxAbs = 0;
      for (var c2 = 0; c2 < N; c2++) {
        var val = Math.abs(A[r][c2]);
        if (val > maxAbs) maxAbs = val;
      }
      if (maxAbs > 0) {
        for (var c3 = 0; c3 < N; c3++) A[r][c3] /= maxAbs;
        b[r] /= maxAbs;
      }
    }

    return V.solve(A, b);
  }
  
  Opt.register({
    id: 'euler-sweep',
    label: '3.2 Уравнение Эйлера (прогонка)',
    doc: 'vario/euler-sweep.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',    label: 'численное решение' },
        { tone: 'discard', label: 'аналитическое (пунктир)' },
        { tone: 'result',  label: 'граничные точки' }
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
      var n = 120;

      plot.spec.domain = function () { return [v.t0, v.t1]; };

      var grids = [];
      v.comps.forEach(function (c) {
        var x = sweepComponent(c, v.t0, v.t1, n);
        grids.push(x);

        var pts = x.map(function (val, i) {
          return [v.t0 + (v.t1 - v.t0) * i / n, val];
        });
        plot.trace(pts, 'path', { width: 2.4, markers: false });

        var ptsA = [];
        for (var i = 0; i <= 200; i++) {
          var t = v.t0 + (v.t1 - v.t0) * i / 200;
          ptsA.push([t, c.analytic(t)]);
        }
        plot.trace(ptsA, 'discard', { width: 1.5, dash: 'dash', markers: false });

        plot.dot(v.t0, x[0], 'result', { symbol: 'circle-open', size: 9 });
        plot.dot(v.t1, x[n], 'result', { symbol: 'circle-open', size: 9 });
        plot.label(v.t1, x[n], c.name + '(t)', { xanchor: 'right', yanchor: 'bottom' });
      });

      var maxErr = 0;
      v.comps.forEach(function (c, idx) {
        for (var i = 0; i <= n; i++) {
          var t = v.t0 + (v.t1 - v.t0) * i / n;
          var e = Math.abs(grids[idx][i] - c.analytic(t));
          if (e > maxErr) maxErr = e;
        }
      });

      var Jnum = V.JfromGrid(v, grids);
      var Jexact = V.Janalytic(v);

      return {
        x: v.t1, fx: grids[0][n], n: n,
        summary: [
          ['метод', 'прогонка (конечные разности)'],
          ['вариант', v.label],
          ['макс. ошибка', Opt.util.num(maxErr, 6)],
          ['J числ.', Opt.util.num(Jnum, 6)],
          ['J точно', Opt.util.num(Jexact, 6)]
        ]
      };
    }
  });
})(window);