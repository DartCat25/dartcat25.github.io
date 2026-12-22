//3.2. Численное решение уравнения Эйлера: метод пристрелки.
(function (root) {
  'use strict';
  var Opt = root.Opt, V = Opt.variational;

  function shootComponent(c, t0, t1, steps) {
    var order = c.order;
    var known = new Array(order).fill(null);
    var endBCs = [];
    c.bcs.forEach(function (bc) {
      if (bc.at === 'start') known[bc.der] = bc.val;
      else endBCs.push(bc);
    });

    var unknownIdx = [];
    for (var j = 0; j < order; j++) {
      if (known[j] === null) unknownIdx.push(j);
    }

    var y0p = new Array(order).fill(0);
    for (var j2 = 0; j2 < order; j2++) {
      if (known[j2] !== null) y0p[j2] = known[j2];
    }

    //однородная часть ODE: F(t,y) − F(t,0)
    var zero = new Array(order).fill(0);
    function odefHom(t, y) {
      var f = c.odef(t, y);
      var f0 = c.odef(t, zero);
      return f.map(function (v, i) { return v - f0[i]; });
    }

    //частное решение при неизвестных = 0 — это «промах»
    var part = V.rk4(c.odef, t0, t1, y0p, steps);
    var endPart = part[part.length - 1].y;

    //однородные отклики на единичные начальные производные
    var basis = unknownIdx.map(function (idx) {
      var y0 = new Array(order).fill(0);
      y0[idx] = 1;
      return V.rk4(odefHom, t0, t1, y0, steps);
    });

    var k = unknownIdx.length;
    var A = [], b = [];
    for (var r = 0; r < k; r++) {
      var bc = endBCs[r];
      var row = [];
      for (var col = 0; col < k; col++) {
        var endState = basis[col][basis[col].length - 1].y;
        row.push(endState[bc.der]);
      }
      A.push(row);
      b.push(bc.val - endPart[bc.der]);
    }

    var coef = V.solve(A, b);

    /* промежуточные выстрелы: последовательно добавляем коэффициенты.
       Последний шаг — уже сошедшаяся траектория. */
    var intermediates = [];
    var y0step = y0p.slice();
    for (var j3 = 0; j3 < k - 1; j3++) {
      y0step[unknownIdx[j3]] += coef[j3];
      intermediates.push(V.rk4(c.odef, t0, t1, y0step, steps));
    }

    var y0 = y0p.slice();
    for (var col2 = 0; col2 < k; col2++) {
      y0[unknownIdx[col2]] += coef[col2];
    }

    var traj = V.rk4(c.odef, t0, t1, y0, steps);
    return {
      traj: traj,
      coef: coef,
      initial: part,
      intermediates: intermediates,
      y0_initial: y0p,
      y0_final: y0,
      unknownIdx: unknownIdx
    };
  }

  Opt.register({
    id: 'euler-shooting',
    label: '3.2 Уравнение Эйлера (пристрелка)',
    doc: 'vario/euler-shooting.md',

    plot: {
      kind: 'curve1d',
      base: false,
      pad: 0.02,
      samples: 240,
      legend: [
        { tone: 'path',    label: 'численное решение' },
        { tone: 'discard', label: 'аналитическое (пунктир)' },
        { tone: 'step',    label: 'промахи (пробные выстрелы)' },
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
      var steps = 200;

      plot.spec.domain = function () { return [v.t0, v.t1]; };

      var trajs = [];
      v.comps.forEach(function (c) {
        var res = shootComponent(c, v.t0, v.t1, steps);
        trajs.push(res.traj);

        //--- промахи: начальное приближение и промежуточные ---
        var missList = [res.initial].concat(res.intermediates);
        missList.forEach(function (tr, idx) {
          var pts = tr.map(function (pt) { return [pt.t, pt.y[0]]; });
          plot.trace(pts, 'step', {
            width: 1.4,
            dash: 'dash',
            markers: false,
            opacity: idx === 0 ? 0.75 : 0.5
          });
        });

        //отметим конечную точку начального промаха
        if (res.initial && res.initial.length) {
          var endMiss = res.initial[res.initial.length - 1];
          plot.dot(endMiss.t, endMiss.y[0], 'step',
            { symbol: 'circle-open', size: 8 });
        }

        //--- сошедшееся численное решение ---
        var pts = res.traj.map(function (pt) { return [pt.t, pt.y[0]]; });
        plot.trace(pts, 'path', { width: 2.4, markers: false });

        //--- аналитическое пунктиром ---
        var ptsA = [];
        for (var i = 0; i <= 200; i++) {
          var t = v.t0 + (v.t1 - v.t0) * i / 200;
          ptsA.push([t, c.analytic(t)]);
        }
        plot.trace(ptsA, 'discard', { width: 1.5, dash: 'dash', markers: false });

        plot.dot(v.t0, res.traj[0].y[0], 'result', { symbol: 'circle-open', size: 9 });
        plot.dot(v.t1, res.traj[res.traj.length - 1].y[0], 'result',
          { symbol: 'circle-open', size: 9 });
        plot.label(v.t1, res.traj[res.traj.length - 1].y[0], c.name + '(t)',
          { xanchor: 'right', yanchor: 'bottom' });
      });

      var maxErr = 0;
      v.comps.forEach(function (c, idx) {
        trajs[idx].forEach(function (pt) {
          var e = Math.abs(pt.y[0] - c.analytic(pt.t));
          if (e > maxErr) maxErr = e;
        });
      });

      var Jnum = V.JfromTrajs(v, trajs);
      var Jexact = V.Janalytic(v);

      return {
        x: v.t1, fx: trajs[0][trajs[0].length - 1].y[0], n: steps,
        summary: [
          ['метод', 'пристрелка'],
          ['вариант', v.label],
          ['макс. ошибка', Opt.util.num(maxErr, 6)],
          ['J числ.', Opt.util.num(Jnum, 6)],
          ['J точно', Opt.util.num(Jexact, 6)]
        ]
      };
    }
  });
})(window);