//3.2. Прямые методы Ритца и Канторовича.
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  //Только варианты с граничными условиями по x(t0), x(t1) и порядком 2.
  var ALLOWED = ['ex1', 'v8', 'v9'];

  function makeW0(v) {
    var x0 = null, x1 = null;
    v.comps[0].bcs.forEach(function (bc) {
      if (bc.der === 0) {
        if (bc.at === 'start') x0 = bc.val;
        else x1 = bc.val;
      }
    });
    return function (t) {
      return x0 + (x1 - x0) * (t - v.t0) / (v.t1 - v.t0);
    };
  }

  function makeBasis(v, type, i) {
    var t0 = v.t0, t1 = v.t1, L = t1 - t0;
    return function (t) {
      var s = (t - t0) / L;
      var env = s * (1 - s);
      if (type === 'ritz') return env * Math.pow(s, i - 1);
      return env * Math.sin(i * Math.PI * s);
    };
  }

  function solveRitz(v, type, n) {
    var W0 = makeW0(v);
    var W = [], Wp = [];
    for (var i = 1; i <= n; i++) {
      var f = makeBasis(v, type, i);
      W.push(f);
      Wp.push(function (t, fn) {
        return V.deriv(fn, t, 1, 1e-4);
      }.bind(null, null));
    }
    //аккуратно: производные через V.deriv
    Wp = W.map(function (fn) {
      return function (t) { return V.deriv(fn, t, 1, 1e-4); };
    });

    function JofA(a) {
      return V.simpson(function (t) {
        var x = W0(t);
        var xp = V.deriv(W0, t, 1, 1e-4);
        for (var i = 0; i < n; i++) {
          x += a[i] * W[i](t);
          xp += a[i] * Wp[i](t);
        }
        return v.comps[0].F(t, x, xp, 0);
      }, v.t0, v.t1, 400);
    }

    var zero = new Array(n).fill(0);
    var J0 = JofA(zero);
    var Jplus = [], Jminus = [], b = [], diag = [];

    for (var i = 0; i < n; i++) {
      var ep = new Array(n).fill(0); ep[i] = 1;
      var em = new Array(n).fill(0); em[i] = -1;
      var jp = JofA(ep), jm = JofA(em);
      Jplus.push(jp);
      Jminus.push(jm);
      b.push((jp - jm) / 4);
      diag.push(jp - J0 - 2 * b[i]);
    }

    var A = [];
    for (var r = 0; r < n; r++) {
      A.push(new Array(n).fill(0));
      A[r][r] = diag[r];
    }

    for (var i1 = 0; i1 < n; i1++) {
      for (var j1 = i1 + 1; j1 < n; j1++) {
        var e = new Array(n).fill(0);
        e[i1] = 1; e[j1] = 1;
        var Jij = JofA(e);
        var Aij = (Jij - Jplus[i1] - Jplus[j1] + J0) / 2;
        A[i1][j1] = A[j1][i1] = Aij;
      }
    }

    var rhs = b.map(function (v) { return -v; });
    var a = V.solve(A, rhs);
    var J = JofA(a);
    return { a: a, J: J, W0: W0, W: W };
  }

  Opt.register({
    id: 'ritz-kantorovich',
    label: '3.2 Ритц и Канторович',
    doc: 'vario/ritz-kantorovich.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',    label: 'приближение xₙ' },
        { tone: 'discard', label: 'аналитическое (пунктир)' }
      ]
    },

    params: [
      {
        id: 'method', label: 'метод', type: 'select', value: 'ritz',
        options: [
          { value: 'ritz',        label: 'Ритц' },
          { value: 'kantorovich', label: 'Канторович' }
        ]
      },
      {
        id: 'variant', label: 'вариант', type: 'select', value: 'v8',
        options: ALLOWED.map(function (id) {
          var v = V.byId(id);
          return { value: id, label: v.label };
        })
      },
      {
        id: 'n', label: 'n (коэффициентов)', type: 'select', value: '2',
        options: [
          { value: '2', label: 'n = 2' },
          { value: '3', label: 'n = 3' },
          { value: '4', label: 'n = 4' }
        ]
      }
    ],

    validate: function (p) {
      var v = V.byId(p.variant);
      if (!v) return 'вариант не найден';
      if (ALLOWED.indexOf(p.variant) < 0) return 'вариант не поддержан в демо';
      if (v.comps[0].order !== 2) return 'поддержаны только уравнения 2-го порядка';
      return null;
    },

    run: function (ctx) {
      var p = ctx.p, plot = ctx.plot;
      var v = V.byId(p.variant);
      var n = parseInt(p.n, 10);

      plot.spec.domain = function () { return [v.t0, v.t1]; };

      var res = solveRitz(v, p.method, n);

      var pts = [];
      for (var i = 0; i <= 240; i++) {
        var t = v.t0 + (v.t1 - v.t0) * i / 240;
        var x = res.W0(t);
        for (var k = 0; k < n; k++) x += res.a[k] * res.W[k](t);
        pts.push([t, x]);
      }
      plot.trace(pts, 'path', { width: 2.4, markers: false });

      var ptsA = [];
      for (var i2 = 0; i2 <= 200; i2++) {
        var t2 = v.t0 + (v.t1 - v.t0) * i2 / 200;
        ptsA.push([t2, v.comps[0].analytic(t2)]);
      }
      plot.trace(ptsA, 'discard', { width: 1.5, dash: 'dash', markers: false });

      plot.label(v.t1, res.W0(v.t1), 'xₙ(t)', { xanchor: 'right', yanchor: 'bottom' });

      return {
        x: v.t1, fx: res.W0(v.t1), n: n,
        summary: [
          ['метод', p.method === 'ritz' ? 'Ритц' : 'Канторович'],
          ['вариант', v.label],
          ['n', n],
          ['J', Opt.util.num(res.J, 6)],
          ['a', res.a.map(function (q) { return Opt.util.num(q, 4); }).join(', ')]
        ]
      };
    }
  });
})(window);