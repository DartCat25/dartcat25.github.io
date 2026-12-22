/* Комбинированный метод штрафных функций для общей задачи
   математического программирования: ограничения-неравенства учитываются
   внутренним логарифмическим барьером, ограничения-равенства — внешним
   квадратичным штрафом. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_OUTER = 40;

  function fmtK(K) {
    if (!isFinite(K)) return '—';
    if (K < 1e4) return String(Math.round(K * 100) / 100);
    return K.toExponential(1);
  }

  Opt.register({
    id: 'combined',
    label: '2.10 Комбинированный метод',
    doc: 'dims/combined.md',
    defaults: 'combined',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',    label: 'линии уровня' },
        { tone: 'boundary', label: 'границы ограничений' },
        { tone: 'roll',     label: 'перемещение в допустимую область' },
        { tone: 'probe',    label: 'начальная точка' },
        { tone: 'path',     label: 'минимумы R(X, Kᵢ)' },
        { tone: 'result',   label: 'минимум' }
      ]
    },

    params: [
      { id: 'expr', label: 'f₀(x₁, x₂) =', type: 'text',
        hint: 'переменные x1, x2; sin, cos, exp, ln, sqrt, ^' },
      { id: 'ineq', label: 'неравенства fᵢ(X) ≥ 0', type: 'text',
        hint: 'через «;», можно оставить пустым' },
      { id: 'eq', label: 'равенства hⱼ(X) = 0', type: 'text',
        hint: 'через «;», можно оставить пустым' },
      { id: 'x0', label: 'x₁⁰ (начало)', type: 'number', step: 0.1 },
      { id: 'y0', label: 'x₂⁰ (начало)', type: 'number', step: 0.1 },
      { id: 'eps', label: 'ε (точность)', type: 'number', step: 0.0001, min: 0 },
      { id: 'step', label: 'шаг перемещения', type: 'number', step: 0.01, min: 0 },
      { id: 'k0', label: 'K₀ (начальный штраф)', type: 'number', step: 1, min: 0 },
      { id: 'c',  label: 'C (рост штрафа)', type: 'number', step: 1, min: 1 }
    ],

    makeFunction: function (p) {
      var f = Opt.expr.compile(p.expr);
      if (f.error) return f;
      var ineq = Opt.expr.compileList(p.ineq);
      if (ineq.error) return { error: ineq.error };
      var eq = Opt.expr.compileList(p.eq);
      if (eq.error) return { error: eq.error };
      if (!ineq.funcs.length && !eq.funcs.length) {
        return { error: 'задайте хотя бы одно ограничение-неравенство или равенство' };
      }
      return { f: f.f };
    },

    validate: function (p) {
      var problem = Opt.util.check2d(p) || Opt.util.checkStep(p);
      if (problem) return problem;
      if (!isFinite(p.k0) || !(p.k0 > 0)) return 'начальный штраф K₀ должен быть положительным числом';
      if (!isFinite(p.c) || !(p.c > 1)) return 'коэффициент роста штрафа C должен быть больше 1';
      return null;
    },

    run: function (ctx) {
      var f0 = ctx.f, p = ctx.p, plot = ctx.plot;

      var ineq = Opt.expr.compileList(p.ineq);
      if (ineq.error) throw new Error(ineq.error);
      var eq = Opt.expr.compileList(p.eq);
      if (eq.error) throw new Error(eq.error);

      var cons = ineq.funcs;
      var links = eq.funcs;
      if (!cons.length && !links.length) {
        throw new Error('задайте хотя бы одно ограничение-неравенство или равенство');
      }

      var x = p.x0, y = p.y0;
      if (!isFinite(f0(x, y))) throw new Error('целевая функция не определена в начальной точке');

      /* Границы: неравенства — сплошные линии fᵢ = 0,
         уравнения связей — штриховые линии hⱼ = 0. */
      cons.forEach(function (c) { plot.curve(c, 'boundary', { width: 1.6 }); });
      links.forEach(function (h) { plot.curve(h, 'boundary', { width: 1.5, dash: 'dash' }); });
      plot.dot(p.x0, p.y0, 'probe', { progress: 0, symbol: 'circle-open', size: 8 });

      /* Логарифмический барьер требует строгой внутренности по неравенствам;
         равенства могут нарушаться — их держит квадратичный штраф. */
      if (cons.length) {
        var mv = Opt.util.moveFeasible(cons, x, y, p.step);
        if (mv.path.length > 1) {
          plot.trace(mv.path, 'roll', { width: 1.6, markers: 3.5, symbol: 'circle-open' });
        }
        if (!mv.ok) {
          throw new Error('не удалось попасть во внутреннюю точку области fᵢ(X) > 0 — ' +
                          'проверьте неравенства и начальную точку');
        }
        x = mv.x; y = mv.y;
      }

      var K = p.k0;
      var C = p.c;

      function R(px, py) {
        var base = f0(px, py);
        if (!isFinite(base)) return Infinity;

        var pen = 0;
        for (var i = 0; i < cons.length; i++) {
          var v = cons[i](px, py);
          if (!isFinite(v) || !(v > 0)) return Infinity;
          pen -= Math.log(v);
        }

        var sq = 0;
        for (var j = 0; j < links.length; j++) {
          var h = links[j](px, py);
          if (!isFinite(h)) return Infinity;
          sq += h * h;
        }

        return base + pen / K + K * sq;
      }

      var pts = [[x, y]];
      var prevX = x, prevY = y;
      var n = 0, last = 0, converged = false;
      var innerTol = Math.max(1e-7, p.eps / 50);

      while (n < MAX_OUTER) {
        var r = Opt.util.minimize2d(R, x, y, { tol: innerTol, maxIter: 400 });
        if (!r.ok || !isFinite(r.fx)) {
          throw new Error('не удалось минимизировать штрафную функцию при K = ' + fmtK(K));
        }

        x = r.x; y = r.y;
        n++;
        pts.push([x, y]);

        last = Math.sqrt((x - prevX) * (x - prevX) + (y - prevY) * (y - prevY));
        prevX = x; prevY = y;

        if (last <= p.eps) { converged = true; break; }
        if (!(K < 1e30)) break;
        K *= C;
      }

      var fx = f0(x, y);
      if (!isFinite(fx)) {
        throw new Error('функция стала неопределённой — проверьте её область определения');
      }

      var viol = 0;
      cons.forEach(function (c) {
        var v = c(x, y);
        if (isFinite(v) && v < 0) viol = Math.max(viol, -v);
      });
      var linkErr = 0;
      links.forEach(function (h) {
        var v = h(x, y);
        if (isFinite(v)) linkErr = Math.max(linkErr, Math.abs(v));
      });

      plot.trace(Opt.util.thin(pts, 200), 'path', { width: 1.8, markers: 4.5 });
      plot.result(x, y);

      var d = Opt.util.digits(p.eps);
      var dd = Math.max(5, d);

      var rows = [
        ['X*', '(' + Opt.util.num(x, dd) + '; ' + Opt.util.num(y, dd) + ')'],
        ['f₀(X*)', Opt.util.num(fx, dd)],
        ['K (последний)', fmtK(K)],
        ['итераций', n],
        ['‖Xᵏ⁺¹ − Xᵏ‖', Opt.util.num(last, d)]
      ];
      if (cons.length) rows.push(['нарушение fᵢ ≥ 0', Opt.util.num(viol, d)]);
      if (links.length) rows.push(['max |hⱼ|', Opt.util.num(linkErr, d)]);
      rows.push(['останов', converged ? 'по ‖ΔX‖ ≤ ε' : 'предел итераций']);

      return { x: x, y: y, fx: fx, n: n, summary: rows };
    }
  });
})(window);
