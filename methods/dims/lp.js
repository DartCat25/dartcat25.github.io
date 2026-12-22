/* Симплекс-метод для задачи линейного программирования на плоскости.
   Ограничения вводятся в произвольной форме (≤, ≥, =); программа сама
   приводит их к каноническому виду, при необходимости строит и решает
   вспомогательную задачу с искусственными переменными, а затем ищет
   оптимум по вершинам допустимой области. */
(function (root) {
  'use strict';

  var Opt = root.Opt;
  var MAX_PIVOT = 2000;
  var BIG = 1e5;          //окно, в котором ищется допустимая область

  //---------------------- разбор ограничений ----------------------

  function parseConstraints(src) {
    var parts = String(src == null ? '' : src).split(/[;\n]+/);
    var rows = [];

    for (var i = 0; i < parts.length; i++) {
      var text = parts[i].trim();
      if (!text) continue;

      var m = text.match(/(<=|>=|≤|≥|=)/);
      if (!m) {
        return { error: 'ограничение ' + (i + 1) + ': нужен знак <=, >= или =' };
      }
      var op = m[1];
      var left = text.slice(0, m.index).trim();
      var right = text.slice(m.index + op.length).trim();

      if (!left || !right) {
        return { error: 'ограничение ' + (i + 1) + ': пустая левая или правая часть' };
      }
      if (/(<=|>=|≤|≥|=)/.test(right)) {
        return { error: 'ограничение ' + (i + 1) + ': несколько знаков сравнения' };
      }

      var L = Opt.expr.compileLinear(left);
      if (L.error) return { error: 'ограничение ' + (i + 1) + ': ' + L.error };
      var R = Opt.expr.compileLinear(right);
      if (R.error) return { error: 'ограничение ' + (i + 1) + ': ' + R.error };

      //left (op) right  →  a·x₁ + b·x₂ (op) d
      var a = L.coef[1] - R.coef[1];
      var b = L.coef[2] - R.coef[2];
      var d = R.coef[0] - L.coef[0];
      if (Math.abs(a) < 1e-12) a = 0;
      if (Math.abs(b) < 1e-12) b = 0;
      if (Math.abs(d) < 1e-12) d = 0;

      if (op === '≤') op = '<=';
      if (op === '≥') op = '>=';

      if (a === 0 && b === 0) {
        var ok = op === '<=' ? d >= 0 : op === '>=' ? d <= 0 : d === 0;
        if (!ok) return { error: 'ограничение ' + (i + 1) + ' несовместно' };
        continue;   //тривиальное ограничение
      }

      //В канонической форме правые части неотрицательны.
      if (d < 0) {
        a = -a; b = -b; d = -d;
        op = op === '<=' ? '>=' : op === '>=' ? '<=' : '=';
      }

      rows.push({
        a: a, b: b, rhs: d,
        type: op === '<=' ? 'le' : op === '>=' ? 'ge' : 'eq'
      });
    }

    if (!rows.length) return { error: 'задайте хотя бы одно содержательное ограничение' };
    return { rows: rows };
  }

  //--------------------------- симплекс ---------------------------

  /* Таблица: T[i][j] — коэффициент при переменной j в ограничении i,
     rhs[i] — правая часть, basis[i] — номер базисной переменной строки i. */
  function buildTableau(rows) {
    var m = rows.length;
    var cols = [];                 //{coef: [по строкам], art: bool}
    var basis = new Array(m);

    function addCol(coef, art) {
      cols.push({ coef: coef, art: !!art });
      return cols.length - 1;
    }

    var c0 = new Array(m), c1 = new Array(m);
    for (var i = 0; i < m; i++) { c0[i] = rows[i].a; c1[i] = rows[i].b; }
    addCol(c0, false);             //x₁
    addCol(c1, false);             //x₂

    for (var r = 0; r < m; r++) {
      var row = rows[r];
      var e = new Array(m);
      for (var q = 0; q < m; q++) e[q] = 0;

      if (row.type === 'le') {
        e[r] = 1;
        basis[r] = addCol(e, false);          //дополнительная
      } else if (row.type === 'ge') {
        e[r] = -1;
        addCol(e, false);                      //дополнительная с −1
        var a1 = new Array(m);
        for (var q1 = 0; q1 < m; q1++) a1[q1] = 0;
        a1[r] = 1;
        basis[r] = addCol(a1, true);           //искусственная
      } else {
        var a2 = new Array(m);
        for (var q2 = 0; q2 < m; q2++) a2[q2] = 0;
        a2[r] = 1;
        basis[r] = addCol(a2, true);           //искусственная
      }
    }

    var N = cols.length;
    var T = new Array(m);
    for (var i2 = 0; i2 < m; i2++) {
      T[i2] = new Array(N);
      for (var j = 0; j < N; j++) T[i2][j] = cols[j].coef[i2];
    }

    return {
      T: T,
      rhs: rows.map(function (r) { return r.rhs; }),
      basis: basis,
      art: cols.map(function (c) { return c.art; }),
      N: N
    };
  }

  /* Одна фаза симплекс-метода. allowed[j] — можно ли вводить переменную j
     в базис. onPivot вызывается после каждой смены базиса. */
  function simplex(T, rhs, basis, costs, allowed, onPivot) {
    var m = T.length, N = costs.length;
    var scale = 1;
    var i, j;
    for (i = 0; i < m; i++) {
      scale = Math.max(scale, Math.abs(rhs[i]));
      for (j = 0; j < N; j++) scale = Math.max(scale, Math.abs(T[i][j]));
    }
    for (j = 0; j < N; j++) scale = Math.max(scale, Math.abs(costs[j]));
    var tol = 1e-10 * scale;

    function objective() {
      var z = 0;
      for (var k = 0; k < m; k++) z += costs[basis[k]] * rhs[k];
      return z;
    }

    var iters = 0;
    for (;;) {
      //ведущий столбец: правило Блэнда — первый подходящий по номеру
      var enter = -1;
      for (j = 0; j < N; j++) {
        if (!allowed[j]) continue;
        var rc = costs[j];
        for (i = 0; i < m; i++) rc -= costs[basis[i]] * T[i][j];
        if (rc < -tol) { enter = j; break; }
      }
      if (enter < 0) {
        return { unbounded: false, iters: iters, z: objective() };
      }

      /* ведущая строка: минимальное отношение rhs / a, при равенстве —
         меньший номер базисной переменной */
      var r = -1, best = Infinity;
      for (i = 0; i < m; i++) {
        var a = T[i][enter];
        if (!(a > tol)) continue;
        var ratio = rhs[i] / a;
        if (r < 0 || ratio < best - tol ||
            (Math.abs(ratio - best) <= tol && basis[i] < basis[r])) {
          r = i;
          best = ratio;
        }
      }
      if (r < 0) {
        return { unbounded: true, iters: iters, z: objective() };
      }

      var piv = T[r][enter];
      for (j = 0; j < N; j++) T[r][j] /= piv;
      rhs[r] /= piv;

      for (i = 0; i < m; i++) {
        if (i === r) continue;
        var f = T[i][enter];
        if (f === 0) continue;
        for (j = 0; j < N; j++) T[i][j] -= f * T[r][j];
        rhs[i] -= f * rhs[r];
        if (Math.abs(rhs[i]) < tol) rhs[i] = 0;
      }

      basis[r] = enter;
      iters++;
      if (onPivot) onPivot();
      if (iters > MAX_PIVOT) throw new Error('симплекс-метод не сошёлся за ' + MAX_PIVOT + ' итераций');
    }
  }

  /* Искусственные переменные, оставшиеся в базисе на нулевом уровне,
     выводятся из базиса; пустые (лишние) строки удаляются. */
  function dropArtificials(T, rhs, basis, art) {
    var i = 0;
    while (i < T.length) {
      if (!art[basis[i]]) { i++; continue; }

      var found = -1;
      for (var j = 0; j < T[i].length; j++) {
        if (!art[j] && Math.abs(T[i][j]) > 1e-10) { found = j; break; }
      }

      if (found < 0) {
        T.splice(i, 1);
        rhs.splice(i, 1);
        basis.splice(i, 1);
        continue;
      }

      var piv = T[i][found];
      for (var j2 = 0; j2 < T[i].length; j2++) T[i][j2] /= piv;
      rhs[i] /= piv;

      for (var k = 0; k < T.length; k++) {
        if (k === i) continue;
        var f = T[k][found];
        if (f === 0) continue;
        for (var j3 = 0; j3 < T[i].length; j3++) T[k][j3] -= f * T[i][j3];
        rhs[k] -= f * rhs[i];
      }

      basis[i] = found;
      i++;
    }
  }

  function solveLP(rows, c1, c2) {
    var tab = buildTableau(rows);
    var T = tab.T, rhs = tab.rhs, basis = tab.basis, art = tab.art;
    var N = tab.N;
    var i, j;

    var costs1 = new Array(N);
    var allowed1 = new Array(N);
    var sumRhs = 0;
    for (j = 0; j < N; j++) { costs1[j] = art[j] ? 1 : 0; allowed1[j] = true; }
    for (i = 0; i < rhs.length; i++) sumRhs += Math.abs(rhs[i]);

    var phase1 = simplex(T, rhs, basis, costs1, allowed1);
    if (phase1.unbounded) throw new Error('вспомогательная задача не ограничена — проверьте ограничения');
    if (phase1.z > 1e-7 * Math.max(1, sumRhs)) {
      throw new Error('допустимая область пуста: вспомогательная задача даёт W* = ' +
                      phase1.z.toPrecision(3));
    }

    dropArtificials(T, rhs, basis, art);

    var costs2 = new Array(N);
    var allowed2 = new Array(N);
    for (j = 0; j < N; j++) {
      costs2[j] = j === 0 ? c1 : j === 1 ? c2 : 0;
      allowed2[j] = !art[j];
    }

    function vertex() {
      var x1 = 0, x2 = 0;
      for (var k = 0; k < T.length; k++) {
        if (basis[k] === 0) x1 = rhs[k];
        else if (basis[k] === 1) x2 = rhs[k];
      }
      if (Math.abs(x1) < 1e-10) x1 = 0;
      if (Math.abs(x2) < 1e-10) x2 = 0;
      return [x1, x2];
    }

    var path = [vertex()];
    var phase2 = simplex(T, rhs, basis, costs2, allowed2, function () {
      var v = vertex();
      var last = path[path.length - 1];
      if (Math.abs(v[0] - last[0]) > 1e-9 || Math.abs(v[1] - last[1]) > 1e-9) {
        path.push(v);
      }
    });

    if (phase2.unbounded) {
      throw new Error('целевая функция не ограничена снизу на допустимой области');
    }

    var end = vertex();
    return {
      x1: end[0],
      x2: end[1],
      iters: phase2.iters,
      phase1: phase1.iters,
      path: path,
      W: phase1.z
    };
  }

  //--------------------- допустимая область -----------------------

  function halfPlanes(rows) {
    var hs = [];
    rows.forEach(function (r) {
      if (r.type === 'le') {
        hs.push([r.a, r.b, r.rhs]);
      } else if (r.type === 'ge') {
        hs.push([-r.a, -r.b, -r.rhs]);
      } else {
        hs.push([r.a, r.b, r.rhs]);
        hs.push([-r.a, -r.b, -r.rhs]);
      }
    });
    hs.push([-1, 0, 0]);   //x₁ ≥ 0
    hs.push([0, -1, 0]);   //x₂ ≥ 0
    return hs;
  }

  //Отсечение многоугольника полуплоскостью a·x + b·y ≤ c.
  function clipHalf(poly, a, b, c) {
    if (!poly.length) return poly;
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var P = poly[i];
      var Q = poly[(i + 1) % poly.length];
      var fp = a * P[0] + b * P[1] - c;
      var fq = a * Q[0] + b * Q[1] - c;
      var inP = fp <= 1e-10;
      var inQ = fq <= 1e-10;

      if (inP) out.push(P);
      if (inP !== inQ) {
        var t = fp / (fp - fq);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
      }
    }
    return out;
  }

  function cleanPoly(poly) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i];
      if (!isFinite(p[0]) || !isFinite(p[1])) continue;
      var q = out[out.length - 1];
      if (q && Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9) continue;
      out.push(p);
    }
    if (out.length > 1) {
      var f = out[0], l = out[out.length - 1];
      if (Math.abs(f[0] - l[0]) < 1e-9 && Math.abs(f[1] - l[1]) < 1e-9) out.pop();
    }
    return out;
  }

  function clipPoly(poly, hs) {
    var out = poly;
    for (var i = 0; i < hs.length && out.length; i++) {
      out = clipHalf(out, hs[i][0], hs[i][1], hs[i][2]);
    }
    return cleanPoly(out);
  }

  function bbox(poly) {
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    poly.forEach(function (p) {
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    });
    return [x0, x1, y0, y1];
  }

  function boxPoly(b) {
    return [[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]];
  }

  function area(poly) {
    var s = 0;
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length];
      s += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(s) / 2;
  }

  /* Окно для неограниченной области: по точкам пересечения границ
     ограничений с осями и между собой; если область в окно не попала,
     окно расширяется. */
  function finiteBox(rows, hs) {
    var lines = rows.map(function (r) { return [r.a, r.b, r.rhs]; });
    lines.push([1, 0, 0]);
    lines.push([0, 1, 0]);

    var pts = [[0, 0]];
    var i, j;
    for (i = 0; i < lines.length; i++) {
      var li = lines[i];
      if (Math.abs(li[0]) > 1e-12) pts.push([li[2] / li[0], 0]);
      if (Math.abs(li[1]) > 1e-12) pts.push([0, li[2] / li[1]]);
      for (j = i + 1; j < lines.length; j++) {
        var lj = lines[j];
        var det = li[0] * lj[1] - lj[0] * li[1];
        if (Math.abs(det) < 1e-12) continue;
        var x = (li[2] * lj[1] - lj[2] * li[1]) / det;
        var y = (li[0] * lj[2] - lj[0] * li[2]) / det;
        if (isFinite(x) && isFinite(y) && Math.abs(x) <= 1e4 && Math.abs(y) <= 1e4) {
          pts.push([x, y]);
        }
      }
    }

    var b = bbox(pts);
    var w = b[1] - b[0], h = b[3] - b[2];
    if (w < 1) { var cx0 = (b[0] + b[1]) / 2; b[0] = cx0 - 0.5; b[1] = cx0 + 0.5; }
    if (h < 1) { var cy0 = (b[2] + b[3]) / 2; b[2] = cy0 - 0.5; b[3] = cy0 + 0.5; }

    for (var k = 0; k < 6; k++) {
      var poly = clipPoly(boxPoly(b), hs);
      if (poly.length >= 3 && area(poly) > 1e-9) {
        //Неограниченную область показываем в окне попросторнее.
        var cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2;
        var hw = Math.max((b[1] - b[0]) / 2, 2);
        var hh = Math.max((b[3] - b[2]) / 2, 2);
        return [cx - hw, cx + hw, cy - hh, cy + hh];
      }

      var cx2 = (b[0] + b[1]) / 2, cy2 = (b[2] + b[3]) / 2;
      var halfW = Math.max((b[1] - b[0]) / 2, 0.5);
      var halfH = Math.max((b[3] - b[2]) / 2, 0.5);
      b = [cx2 - 2 * halfW, cx2 + 2 * halfW, cy2 - 2 * halfH, cy2 + 2 * halfH];
    }
    return b;
  }

  //Отрезок прямой a·x + b·y = c внутри прямоугольника view.
  function clipLine(a, b, c, view) {
    var pts = [];
    var x0 = view[0], x1 = view[1], y0 = view[2], y1 = view[3];
    var eps = 1e-9;

    if (Math.abs(b) > 1e-12) {
      [x0, x1].forEach(function (x) {
        var y = (c - a * x) / b;
        if (y >= y0 - eps && y <= y1 + eps) pts.push([x, y]);
      });
    }
    if (Math.abs(a) > 1e-12) {
      [y0, y1].forEach(function (y) {
        var x = (c - b * y) / a;
        if (x >= x0 - eps && x <= x1 + eps) pts.push([x, y]);
      });
    }

    var uniq = [];
    pts.forEach(function (p) {
      for (var i = 0; i < uniq.length; i++) {
        if (Math.abs(uniq[i][0] - p[0]) < 1e-9 && Math.abs(uniq[i][1] - p[1]) < 1e-9) return;
      }
      uniq.push(p);
    });
    if (uniq.length < 2) return null;

    var best = null, bestD = -1;
    for (var i = 0; i < uniq.length; i++) {
      for (var j = i + 1; j < uniq.length; j++) {
        var d = Math.pow(uniq[i][0] - uniq[j][0], 2) + Math.pow(uniq[i][1] - uniq[j][1], 2);
        if (d > bestD) { bestD = d; best = [uniq[i], uniq[j]]; }
      }
    }
    return best;
  }

  function fmt(v) {
    if (!isFinite(v)) return '—';
    var r = Math.round(v * 1e6) / 1e6;
    if (Math.abs(r) < 1e-9) r = 0;
    return String(r);
  }

  //--------------------------- регистрация ------------------------

  Opt.register({
    id: 'lp',
    label: '2.11 Симплекс-метод ЛП',
    doc: 'dims/lp.md',
    defaults: 'lp',

    plot: {
      kind: 'field2d',
      grid: 120,
      radius: 2.2,
      legend: [
        { tone: 'level',    label: 'линии уровня f₀' },
        { tone: 'feasible', label: 'допустимая область' },
        { tone: 'boundary', label: 'границы ограничений' },
        { tone: 'path',     label: 'путь по вершинам' },
        { tone: 'probe',    label: 'начальная вершина' },
        { tone: 'result',   label: 'оптимум' }
      ]
    },

    params: [
      { id: 'c1', label: 'c₁ (при x₁)', type: 'number', step: 0.1 },
      { id: 'c2', label: 'c₂ (при x₂)', type: 'number', step: 0.1 },
      { id: 'cons', label: 'ограничения', type: 'text',
        hint: 'через «;»: x1 >= 10; x2 >= 5; x1 + x2 <= 20; -x1 + 4*x2 <= 20' }
    ],

    makeFunction: function (p) {
      return {
        f: function (x1, x2) { return p.c1 * x1 + p.c2 * x2; }
      };
    },

    validate: function (p) {
      if (!isFinite(p.c1) || !isFinite(p.c2)) {
        return 'коэффициенты целевой функции должны быть числами';
      }
      var parsed = parseConstraints(p.cons);
      if (parsed.error) return parsed.error;
      return null;
    },

    run: function (ctx) {
      var p = ctx.p, plot = ctx.plot;

      var parsed = parseConstraints(p.cons);
      if (parsed.error) throw new Error(parsed.error);
      var rows = parsed.rows;

      var lp = solveLP(rows, p.c1, p.c2);
      var x1 = lp.x1, x2 = lp.x2;
      var f0 = p.c1 * x1 + p.c2 * x2;

      /* Допустимая область: отсечение большого окна полуплоскостями.
         Если она не ограничена, для показа берётся конечное окно.
         При ограничениях-равенствах область может быть отрезком или
         точкой (нулевой площади) — тогда рамку берём по найденному пути. */
      var hs = halfPlanes(rows);
      var huge = [-BIG, BIG, -BIG, BIG];
      var poly = clipPoly(boxPoly(huge), hs);
      var solid = poly.length >= 3 && area(poly) > 1e-12;

      var box;
      if (solid) {
        var bounded = poly.every(function (q) {
          return Math.abs(q[0]) < BIG * 0.99 && Math.abs(q[1]) < BIG * 0.99;
        });
        box = bounded ? bbox(poly) : finiteBox(rows, hs);
      } else {
        var pts = lp.path.slice();
        if (poly.length) pts = pts.concat(poly);
        if (!pts.length) pts = [[0, 0]];
        box = bbox(pts);
        var w0 = box[1] - box[0], h0 = box[3] - box[2];
        if (w0 < 1) { var cx = (box[0] + box[1]) / 2; box[0] = cx - 0.5; box[1] = cx + 0.5; }
        if (h0 < 1) { var cy = (box[2] + box[3]) / 2; box[2] = cy - 0.5; box[3] = cy + 0.5; }
      }

      var bw = Math.max(box[1] - box[0], 1e-9);
      var bh = Math.max(box[3] - box[2], 1e-9);
      var view = [
        box[0] - 0.12 * Math.max(bw, 1),
        box[1] + 0.12 * Math.max(bw, 1),
        box[2] - 0.12 * Math.max(bh, 1),
        box[3] + 0.12 * Math.max(bh, 1)
      ];

      var region = solid ? clipPoly(boxPoly(box), hs) : [];

      plot.setView([view[0], view[1]], [view[2], view[3]], { exact: true });
      if (region.length >= 3 && area(region) > 1e-12) {
        plot.region(region, 'feasible', { progress: 1 });
      }

      rows.forEach(function (r) {
        var seg = clipLine(r.a, r.b, r.rhs, view);
        if (!seg) return;
        plot.segment(seg[0][0], seg[0][1], seg[1][0], seg[1][1], 'boundary', {
          width: 1.6,
          dash: r.type === 'eq' ? 'dash' : undefined
        });
      });

      var path = lp.path;
      if (path.length) {
        plot.dot(path[0][0], path[0][1], 'probe', { progress: 0, symbol: 'circle-open', size: 8 });
      }
      plot.trace(path, 'path', { width: 2.0, markers: 5 });
      plot.result(x1, x2);

      var rowsOut = [
        ['X*', '(' + fmt(x1) + '; ' + fmt(x2) + ')'],
        ['f₀(X*)', fmt(f0)],
        ['итераций (основная задача)', lp.iters]
      ];
      if (lp.phase1 > 0) {
        rowsOut.push(['итераций (вспомогательная)', lp.phase1]);
      }
      rowsOut.push(['вершин в пути', path.length]);

      return { x: x1, y: x2, fx: f0, n: lp.iters, summary: rowsOut };
    }
  });
})(window);
