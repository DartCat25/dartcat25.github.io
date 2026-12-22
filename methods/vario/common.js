//variational-common.js — общие средства для вариационных методов.
(function (root) {
  'use strict';
  var Opt = root.Opt = root.Opt || {};
  var V = Opt.variational = {};

  //--- Симпсон ---
  V.simpson = function (f, a, b, n) {
    n = n || 400;
    if (n % 2) n++;
    var h = (b - a) / n;
    var sum = f(a) + f(b);
    for (var i = 1; i < n; i++) {
      sum += (i % 2 ? 4 : 2) * f(a + i * h);
    }
    return sum * h / 3;
  };

  //--- Численные производные ---
  V.deriv = function (f, t, k, h) {
    h = h || 1e-4;
    if (k === 0) return f(t);
    if (k === 1) return (f(t + h) - f(t - h)) / (2 * h);
    if (k === 2) return (f(t + h) - 2 * f(t) + f(t - h)) / (h * h);
    throw new Error('deriv: порядок не поддержан');
  };

  //--- RK4 для y' = f(t, y) ---
  V.rk4 = function (f, t0, t1, y0, steps) {
    steps = steps || 200;
    var h = (t1 - t0) / steps;
    var y = y0.slice();
    var t = t0;
    var out = [{ t: t, y: y.slice() }];
    for (var s = 0; s < steps; s++) {
      var k1 = f(t, y);
      var y2 = y.map(function (v, i) { return v + 0.5 * h * k1[i]; });
      var k2 = f(t + 0.5 * h, y2);
      var y3 = y.map(function (v, i) { return v + 0.5 * h * k2[i]; });
      var k3 = f(t + 0.5 * h, y3);
      var y4 = y.map(function (v, i) { return v + h * k3[i]; });
      var k4 = f(t + h, y4);
      y = y.map(function (v, i) {
        return v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      });
      t += h;
      out.push({ t: t, y: y.slice() });
    }
    return out;
  };

  //--- Гаусс для A x = b ---
  V.solve = function (A, b) {
    var n = b.length;
    var M = A.map(function (row, i) { return row.concat([b[i]]); });
    for (var col = 0; col < n; col++) {
      var piv = col;
      for (var r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      }
      if (Math.abs(M[piv][col]) < 1e-13) throw new Error('вырожденная система');
      var tmp = M[col]; M[col] = M[piv]; M[piv] = tmp;
      var d = M[col][col];
      for (var j = col; j <= n; j++) M[col][j] /= d;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var f = M[r2][col];
        if (!f) continue;
        for (var j2 = col; j2 <= n; j2++) M[r2][j2] -= f * M[col][j2];
      }
    }
    return M.map(function (row) { return row[n]; });
  };

  //--- Веса конечных разностей (Fornberg) ---
    V.fdWeights = function (nodes, z, m) {
    var n = nodes.length;
    if (n === 1) return [m === 0 ? 1 : 0];

    var scale = 0;
    for (var i = 0; i < n; i++) {
        var d = Math.abs(nodes[i] - z);
        if (d > scale) scale = d;
    }
    if (!(scale > 0)) return new Array(n).fill(0);

    var fact = 1;
    for (var q = 2; q <= m; q++) fact *= q;

    var A = [], b = [];
    for (var p = 0; p < n; p++) {
        var row = [];
        for (var j = 0; j < n; j++) {
        var u = (nodes[j] - z) / scale;
        row.push(Math.pow(u, p));
        }
        A.push(row);
        b.push(p === m ? fact / Math.pow(scale, m) : 0);
    }
    return V.solve(A, b);
    };

  //--- Варианты ---
  V.variants = [
    {
      id: 'ex1', label: 'Пример 1: ∫₁²[(x′)²−2tx]dt',
      formula: 'x(t) = t(1 − t²)/6',
      t0: 1, t1: 2,
      comps: [{
        name: 'x', order: 2,
        analytic: function (t) { return t * (1 - t * t) / 6; },
        odef: function (t, y) { return [y[1], -t]; },
        lin: function (t) { return { c: [0, 0, 1], rhs: -t }; },
        bcs: [
          { at: 'start', der: 0, val: 0 },
          { at: 'end',   der: 0, val: -1 }
        ],
        F: function (t, x, xp) { return xp * xp - 2 * t * x; }
      }]
    },
    {
      id: 'v8', label: 'Вариант 8: ∫₋₁⁰[(x′)²−2tx]dt',
      formula: 'x(t) = −t³/6 + 13t/6 + 2',
      t0: -1, t1: 0,
      comps: [{
        name: 'x', order: 2,
        analytic: function (t) { return -t * t * t / 6 + 13 * t / 6 + 2; },
        odef: function (t, y) { return [y[1], -t]; },
        lin: function (t) { return { c: [0, 0, 1], rhs: -t }; },
        bcs: [
          { at: 'start', der: 0, val: 0 },
          { at: 'end',   der: 0, val: 2 }
        ],
        F: function (t, x, xp) { return xp * xp - 2 * t * x; }
      }]
    },
    {
      id: 'v9', label: 'Вариант 9: ∫₁ᵉ[t(x′)² + xx′]dt',
      formula: 'x(t) = ln t',
      t0: 1, t1: Math.E,
      comps: [{
        name: 'x', order: 2,
        analytic: function (t) { return Math.log(t); },
        odef: function (t, y) { return [y[1], -y[1] / t]; },
        lin: function (t) { return { c: [0, 1, t], rhs: 0 }; },
        bcs: [
          { at: 'start', der: 0, val: 0 },
          { at: 'end',   der: 0, val: 1 }
        ],
        F: function (t, x, xp) { return t * xp * xp + x * xp; }
      }]
    },
    {
      id: 'v10', label: 'Вариант 10: ∫₀¹[x² + 2(x′)² + (x″)²]dt',
      formula: 'x(t) = (1 − t) sh t',
      t0: 0, t1: 1,
      comps: [{
        name: 'x', order: 4,
        analytic: function (t) { return (1 - t) * Math.sinh(t); },
        odef: function (t, y) { return [y[1], y[2], y[3], 2 * y[2] - y[0]]; },
        lin: function (t) { return { c: [1, 0, -2, 0, 1], rhs: 0 }; },
        bcs: [
          { at: 'start', der: 0, val: 0 },
          { at: 'start', der: 1, val: 1 },
          { at: 'end',   der: 0, val: 0 },
          { at: 'end',   der: 1, val: -Math.sinh(1) }
        ],
        F: function (t, x, xp, xpp) { return x * x + 2 * xp * xp + xpp * xpp; }
      }]
    },
    {
      id: 'v11', label: 'Вариант 11: ∫₋₁⁰[240x − (x″)²]dt',
      formula: 'x(t) = t⁶/6 + t⁴ + t³/6',
      t0: -1, t1: 0,
      comps: [{
        name: 'x', order: 6,
        analytic: function (t) {
          return Math.pow(t, 6) / 6 + Math.pow(t, 4) + Math.pow(t, 3) / 6;
        },
        odef: function (t, y) { return [y[1], y[2], y[3], y[4], y[5], 120]; },
        lin: function (t) { return { c: [0, 0, 0, 0, 0, 0, 1], rhs: 120 }; },
        bcs: [
          { at: 'start', der: 0, val: 1 },
          { at: 'start', der: 1, val: -4.5 },
          { at: 'start', der: 2, val: 16 },
          { at: 'end',   der: 0, val: 0 },
          { at: 'end',   der: 1, val: 0 },
          { at: 'end',   der: 2, val: 0 }
        ],
        F: function (t, x, xp, xpp) { return 240 * x - xpp * xpp; }
      }]
    },
    {
      id: 'ex2', label: 'Пример 2: ∫₀¹[360t²x − (x″)²]dt',
      formula: 'x(t) = t⁶/2 + 3t³/2 − 3t² + t',
      t0: 0, t1: 1,
      comps: [{
        name: 'x', order: 4,
        analytic: function (t) {
          return 0.5 * Math.pow(t, 6) + 1.5 * Math.pow(t, 3) - 3 * t * t + t;
        },
        odef: function (t, y) { return [y[1], y[2], y[3], 180 * t * t]; },
        lin: function (t) { return { c: [0, 0, 0, 0, 1], rhs: 180 * t * t }; },
        bcs: [
          { at: 'start', der: 0, val: 0 },
          { at: 'start', der: 1, val: 1 },
          { at: 'end',   der: 0, val: 0 },
          { at: 'end',   der: 1, val: 2.5 }
        ],
        F: function (t, x, xp, xpp) { return 360 * t * t * x - xpp * xpp; }
      }]
    },
    {
      id: 'ex3', label: 'Пример 3 (система x, y)',
      formula: 'x(t) = t;  y(t) = sh(t − 1)/sh 1',
      t0: 1, t1: 2,
      comps: [
        {
          name: 'x', order: 2,
          analytic: function (t) { return t; },
          odef: function (t, y) { return [y[1], 0]; },
          lin: function (t) { return { c: [0, 0, 1], rhs: 0 }; },
          bcs: [
            { at: 'start', der: 0, val: 1 },
            { at: 'end',   der: 0, val: 2 }
          ],
          F: function (t, x, xp) { return xp * xp; }
        },
        {
          name: 'y', order: 2,
          analytic: function (t) { return Math.sinh(t - 1) / Math.sinh(1); },
          odef: function (t, y) { return [y[1], y[0]]; },
          lin: function (t) { return { c: [-1, 0, 1], rhs: 0 }; },
          bcs: [
            { at: 'start', der: 0, val: 0 },
            { at: 'end',   der: 0, val: 1 }
          ],
          F: function (t, x, xp) { return x * x + xp * xp; }
        }
      ]
    }
  ];

  V.byId = function (id) {
    return V.variants.filter(function (v) { return v.id === id; })[0];
  };

  //J по аналитическому решению
  V.Janalytic = function (v) {
    return V.simpson(function (t) {
      var sum = 0;
      v.comps.forEach(function (c) {
        var x = c.analytic(t);
        var xp = V.deriv(c.analytic, t, 1, 1e-4);
        var xpp = V.deriv(c.analytic, t, 2, 1e-3);
        sum += c.F(t, x, xp, xpp);
      });
      return sum;
    }, v.t0, v.t1, 400);
  };

  //J по траекториям RK4: trajs — массив выходов V.rk4 для каждого компонента
  V.JfromTrajs = function (v, trajs) {
    var steps = trajs[0].length - 1;
    var h = (v.t1 - v.t0) / steps;
    var sum = 0;
    for (var i = 0; i <= steps; i++) {
      var t = v.t0 + i * h;
      var val = 0;
      for (var c = 0; c < v.comps.length; c++) {
        var comp = v.comps[c];
        var y = trajs[c][i].y;
        var x = y[0];
        var xp = y[1];
        var xpp = comp.order >= 3 ? y[2] : 0;
        val += comp.F(t, x, xp, xpp);
      }
      var w = (i === 0 || i === steps) ? 1 : (i % 2 ? 4 : 2);
      sum += w * val;
    }
    return sum * h / 3;
  };

  //J по сетке x_i (сетка общая по t)
  V.JfromGrid = function (v, grids) {
    var n = grids[0].length - 1;
    var h = (v.t1 - v.t0) / n;
    function d1(x, i) {
      if (i === 0) return (-3 * x[0] + 4 * x[1] - x[2]) / (2 * h);
      if (i === n) return (3 * x[n] - 4 * x[n - 1] + x[n - 2]) / (2 * h);
      return (x[i + 1] - x[i - 1]) / (2 * h);
    }
    function d2(x, i) {
      if (i === 0) return (x[0] - 2 * x[1] + x[2]) / (h * h);
      if (i === n) return (x[n] - 2 * x[n - 1] + x[n - 2]) / (h * h);
      return (x[i + 1] - 2 * x[i] + x[i - 1]) / (h * h);
    }
    var sum = 0;
    for (var i = 0; i <= n; i++) {
      var t = v.t0 + i * h;
      var val = 0;
      for (var c = 0; c < v.comps.length; c++) {
        var comp = v.comps[c];
        var x = grids[c][i];
        val += comp.F(t, x, d1(grids[c], i), d2(grids[c], i));
      }
      var w = (i === 0 || i === n) ? 1 : (i % 2 ? 4 : 2);
      sum += w * val;
    }
    return sum * h / 3;
  };

  //J для кусочно-линейной функции на одном компоненте (метод локальных вариаций)
  V.Jpiecewise = function (v, xs, nIntervals) {
    var c = v.comps[0];
    var h = (v.t1 - v.t0) / nIntervals;
    var total = 0;
    for (var i = 0; i < nIntervals; i++) {
      var ta = v.t0 + i * h;
      var tb = ta + h;
      var tm = (ta + tb) / 2;
      var xl = xs[i], xr = xs[i + 1];
      var xm = (xl + xr) / 2;
      var slope = (xr - xl) / h;
      var fa = c.F(ta, xl, slope, 0);
      var fm = c.F(tm, xm, slope, 0);
      var fb = c.F(tb, xr, slope, 0);
      total += (h / 6) * (fa + 4 * fm + fb);
    }
    return total;
  };

})(window);