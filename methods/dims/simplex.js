/* Симплексный метод Нелдера — Мида.
   Симплекс на плоскости — треугольник; на каждой итерации худшая вершина
   отражается, растягивается или сжимается, а при неудаче симплекс
   стягивается к лучшей вершине. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_ITER = 500;

  var ALPHA = 1;     //отражение
  var BETA = 2;      //растяжение
  var GAMMA = 0.5;   //сжатие

  Opt.register({
    id: 'simplex',
    label: '2.6 Симплексный метод',
    doc: 'dims/simplex.md',
    defaults: 'field',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',   label: 'линии уровня' },
        { tone: 'simplex', label: 'симплексы' },
        { tone: 'step',    label: 'пробные точки' },
        { tone: 'path',    label: 'лучшая вершина' },
        { tone: 'result',  label: 'минимум' }
      ]
    },

    params: [
      { id: 'expr', label: 'f(x₁, x₂) =', type: 'text',
        hint: 'переменные x1, x2; sin, cos, exp, ln, sqrt, ^' },
      { id: 'x0', label: 'x₁⁰ (вершина)', type: 'number', step: 0.1 },
      { id: 'y0', label: 'x₂⁰ (вершина)', type: 'number', step: 0.1 },
      { id: 'k',  label: 'k (сторона)',   type: 'number', step: 0.05, min: 0 },
      { id: 'eps', label: 'ε (точность)', type: 'number', step: 0.0001, min: 0 }
    ],

    makeFunction: function (p) { return Opt.expr.compile(p.expr); },

    validate: function (p) {
      var problem = Opt.util.check2d(p);
      if (problem) return problem;
      if (!isFinite(p.k) || !(p.k > 0)) return 'сторона симплекса должна быть положительным числом';
      return null;
    },

    run: function (ctx) {
      var f = ctx.f, p = ctx.p, plot = ctx.plot;

      //начальный симплекс: X¹, X² = X¹ + k·e₁, X³ = X² + k·e₂
      var verts = [
        [p.x0, p.y0],
        [p.x0 + p.k, p.y0],
        [p.x0 + p.k, p.y0 + p.k]
      ];
      var fv = verts.map(function (v) { return f(v[0], v[1]); });
      if (!fv.every(isFinite)) throw new Error('функция не определена в вершинах начального симплекса');

      function put(i, x, y, v) { verts[i] = [x, y]; fv[i] = v; }

      var shots = [];                 //снимки симплекса для графика
      var trials = [];                //отладочные пробные точки
      var path = [];
      var n = 0, sigma = 0, last = '—';

      while (n < MAX_ITER) {
        //порядок вершин: l — лучшая, g — средняя, h — худшая
        var order = [0, 1, 2].sort(function (a, b) { return fv[a] - fv[b]; });
        var l = order[0], g = order[1], h = order[2];

        var mean = (fv[0] + fv[1] + fv[2]) / 3;
        sigma = Math.sqrt(((fv[0] - mean) * (fv[0] - mean) +
                           (fv[1] - mean) * (fv[1] - mean) +
                           (fv[2] - mean) * (fv[2] - mean)) / 3);

        shots.push(verts.map(function (v) { return v.slice(); }));
        path.push([verts[l][0], verts[l][1]]);

        if (sigma < p.eps) break;

        //центр тяжести всех вершин, кроме худшей
        var cx = (verts[l][0] + verts[g][0]) / 2;
        var cy = (verts[l][1] + verts[g][1]) / 2;

        //отражение
        var rx = cx + ALPHA * (cx - verts[h][0]);
        var ry = cy + ALPHA * (cy - verts[h][1]);
        var fr = f(rx, ry);
        trials.push([rx, ry]);

        if (fr < fv[l]) {
          //растяжение
          var ex = cx + BETA * (rx - cx);
          var ey = cy + BETA * (ry - cy);
          var fe = f(ex, ey);
          trials.push([ex, ey]);
          if (fe < fr) { put(h, ex, ey, fe); last = 'растяжение'; }
          else { put(h, rx, ry, fr); last = 'отражение'; }
        } else if (fr < fv[g]) {
          put(h, rx, ry, fr);
          last = 'отражение';
        } else {
          //сжатие: наружное, если отражение лучше худшей вершины, иначе внутреннее
          var sx, sy;
          if (fr < fv[h]) {
            sx = cx + GAMMA * (rx - cx);
            sy = cy + GAMMA * (ry - cy);
          } else {
            sx = cx + GAMMA * (verts[h][0] - cx);
            sy = cy + GAMMA * (verts[h][1] - cy);
          }
          var fs = f(sx, sy);
          trials.push([sx, sy]);

          if (fs < Math.min(fr, fv[h])) {
            put(h, sx, sy, fs);
            last = 'сжатие';
          } else {
            //редукция: все вершины к лучшей
            for (var i = 0; i < 3; i++) {
              if (i === l) continue;
              var nx = verts[l][0] + 0.5 * (verts[i][0] - verts[l][0]);
              var ny = verts[l][1] + 0.5 * (verts[i][1] - verts[l][1]);
              verts[i] = [nx, ny];
              fv[i] = f(nx, ny);
            }
            last = 'редукция';
          }
        }

        n++;
      }

      //худшая и лучшая вершины итогового симплекса
      var best = 0;
      for (var j = 1; j < 3; j++) if (fv[j] < fv[best]) best = j;

      var bx = verts[best][0], by = verts[best][1], bf = fv[best];
      if (!isFinite(bf)) throw new Error('функция стала неопределённой — проверьте её область определения');

      //Слишком много симплексов на графике не нужно: оставляем ~50.
      var step = Math.max(1, Math.ceil(shots.length / 50));
      for (var s = 0; s < shots.length; s += step) {
        plot.poly(shots[s], 'simplex', { progress: s / Math.max(1, shots.length - 1) });
      }
      if (shots.length && (shots.length - 1) % step !== 0) {
        plot.poly(shots[shots.length - 1], 'simplex', { progress: 1 });
      }

      plot.trace(Opt.util.thin(path, 400), 'path');

      //пробные точки: отражения, растяжения и сжатия, которые оценивались
      var tr = Opt.util.thin(trials, 400);
      tr.forEach(function (q, i) {
        plot.dot(q[0], q[1], 'step', {
          progress: i / Math.max(1, tr.length - 1),
          symbol: 'circle-open',
          size: 4
        });
      });

      plot.result(bx, by);

      var d = Opt.util.digits(p.eps);
      var dd = Math.max(5, d);

      return {
        x: bx, y: by, fx: bf, n: n,
        summary: [
          ['X*', '(' + Opt.util.num(bx, dd) + '; ' + Opt.util.num(by, dd) + ')'],
          ['f(X*)', Opt.util.num(bf, dd)],
          ['итераций', n],
          ['σ (разброс f)', Opt.util.num(sigma, d)],
          ['последняя операция', last]
        ]
      };
    }
  });
})(window);
