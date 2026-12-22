/* min1d.js — одномерная минимизация, общая для многомерных методов.
   Методы многих переменных сводят каждый шаг к поиску минимума вдоль
   прямой, поэтому здесь лежат «золотое» сечение, локализация отрезка
   и спуск вдоль заданного направления. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  var PHI = (Math.sqrt(5) - 1) / 2;   //≈ 0,618

  //Минимум f на [a, b] методом «золотого» сечения.
  function golden(f, a, b, eps) {
    var x1 = b - PHI * (b - a);
    var x2 = a + PHI * (b - a);
    var f1 = f(x1), f2 = f(x2);
    var n = 2, guard = 0;

    while (b - a > eps && guard++ < 300) {
      if (f1 < f2) {
        b = x2; x2 = x1; f2 = f1;
        x1 = b - PHI * (b - a); f1 = f(x1);
      } else {
        a = x1; x1 = x2; f1 = f2;
        x2 = a + PHI * (b - a); f2 = f(x2);
      }
      n++;
    }

    var x = (a + b) / 2;
    return { x: x, fx: f(x), a: a, b: b, n: n + 1 };
  }

  /**
   * Минимум g(h) около h = 0.
   * Сначала подбирается начальный шаг (если предложенный слишком велик,
   * он дробится), затем отрезок локализации расширяется с удвоением шага
   * и уточняется «золотым» сечением. Возвращает {h, fh, evals}.
   */
  function lineSearch(g, step, eps) {
    if (!(step > 0)) step = 0.1;

    var g0 = g(0), evals = 1;
    if (!isFinite(g0)) return { h: 0, fh: g0, evals: evals };

    /* Направление спуска: ищем шаг, на котором функция убывает.
       Проверяем оба знака — направление из метода может оказаться
       не строго спусковым (например, ось при овражной функции). */
    var s = step, h1 = null, g1 = null, dir = 1;
    for (var i = 0; i < 20; i++) {
      var fwd = g(s);
      evals++;
      if (isFinite(fwd) && fwd < g0) { h1 = s; g1 = fwd; dir = 1; break; }

      var back = g(-s);
      evals++;
      if (isFinite(back) && back < g0) { h1 = -s; g1 = back; dir = -1; break; }

      s /= 4;
      if (s < 1e-9) break;
    }

    if (h1 === null) return { h: 0, fh: g0, evals: evals };

    var h0 = 0, gh0 = g0;
    var h2 = h1 + dir * s, g2 = g(h2);
    evals++;

    var guard = 0;
    while (guard++ < 60) {
      if (!isFinite(g2)) {
        /* Упёрлись в границу области определения (барьерная функция).
           Ищем допустимую точку за h1, где функция уже не убывает. */
        var bad = h2, good = h1, bracketed = false;
        for (var k = 0; k < 60; k++) {
          var mid = (good + bad) / 2;
          var gm = g(mid);
          evals++;
          if (!isFinite(gm)) { bad = mid; continue; }
          if (gm >= g1) { h2 = mid; g2 = gm; bracketed = true; break; }
          h0 = h1; gh0 = g1;
          h1 = mid; g1 = gm;
          good = mid;
        }
        if (!bracketed) return { h: h1, fh: g1, evals: evals };
        break;
      }
      if (g2 < g1) {
        h0 = h1; gh0 = g1;
        h1 = h2; g1 = g2;
        s *= 2;
        h2 = h1 + dir * s; g2 = g(h2);
        evals++;
      } else {
        break;
      }
    }

    var lo = Math.min(h0, h2), hi = Math.max(h0, h2);
    var r = golden(g, lo, hi, eps);
    return { h: r.x, fh: r.fx, evals: evals + r.n };
  }

  //Градиент функции двух переменных: центральная разность.
  function grad(f, x, y, dx) {
    var h = dx > 0 ? dx : 1e-5;
    return [
      (f(x + h, y) - f(x - h, y)) / (2 * h),
      (f(x, y + h) - f(x, y - h)) / (2 * h)
    ];
  }

  /* Градиент с запасным вариантом у границы области определения:
     если центральная разность выходит за область, берём одностороннюю. */
  function gradSafe(f, x, y, dx) {
    var h = dx > 0 ? dx : 1e-5;
    var f0 = f(x, y);
    var xp = f(x + h, y), xm = f(x - h, y);
    var yp = f(x, y + h), ym = f(x, y - h);
    var gx, gy;

    if (isFinite(xp) && isFinite(xm)) gx = (xp - xm) / (2 * h);
    else if (isFinite(xp) && isFinite(f0)) gx = (xp - f0) / h;
    else if (isFinite(xm) && isFinite(f0)) gx = (f0 - xm) / h;
    else gx = NaN;

    if (isFinite(yp) && isFinite(ym)) gy = (yp - ym) / (2 * h);
    else if (isFinite(yp) && isFinite(f0)) gy = (yp - f0) / h;
    else if (isFinite(ym) && isFinite(f0)) gy = (f0 - ym) / h;
    else gy = NaN;

    return [gx, gy];
  }

  /**
   * Безусловная минимизация функции двух переменных: квазиньютоновский
   * метод BFGS с разностным градиентом и поиском шага по Армихо.
   * Нужен методам штрафных функций, где внутренняя задача решается
   * многократно при растущем коэффициенте штрафа.
   * Возвращает {x, y, fx, n, path, ok}.
   */
  function minimize2d(f, x, y, opts) {
    opts = opts || {};
    var tol = opts.tol > 0 ? opts.tol : 1e-6;
    var maxIter = opts.maxIter || 200;
    var dx = opts.dx > 0 ? opts.dx : 1e-5;

    var H = [1, 0, 0, 1];
    var path = [[x, y]];
    var fx = f(x, y);
    var n = 0;
    if (!isFinite(fx)) return { x: x, y: y, fx: fx, n: n, path: path, ok: false };

    for (; n < maxIter; n++) {
      var g = gradSafe(f, x, y, dx);
      if (!isFinite(g[0]) || !isFinite(g[1])) break;
      var g2 = g[0] * g[0] + g[1] * g[1];
      if (g2 <= tol * tol) break;

      var d0 = -(H[0] * g[0] + H[1] * g[1]);
      var d1 = -(H[2] * g[0] + H[3] * g[1]);
      var dg = d0 * g[0] + d1 * g[1];
      if (!(dg < 0)) {
        H = [1, 0, 0, 1];
        d0 = -g[0]; d1 = -g[1];
        dg = -g2;
      }

      var alpha = 1, nx, ny, nf, ok = false;
      for (var ls = 0; ls < 60; ls++) {
        nx = x + alpha * d0;
        ny = y + alpha * d1;
        nf = f(nx, ny);
        if (isFinite(nf) && nf <= fx + 1e-4 * alpha * dg) { ok = true; break; }
        alpha *= 0.5;
      }
      if (!ok) break;

      var sx = nx - x, sy = ny - y;
      var gn = gradSafe(f, nx, ny, dx);
      if (!isFinite(gn[0]) || !isFinite(gn[1])) {
        x = nx; y = ny; fx = nf;
        path.push([x, y]);
        break;
      }

      var yv0 = gn[0] - g[0], yv1 = gn[1] - g[1];
      var syv = sx * yv0 + sy * yv1;
      if (syv > 1e-12) {
        var rho = 1 / syv;
        var Hy0 = H[0] * yv0 + H[1] * yv1;
        var Hy1 = H[2] * yv0 + H[3] * yv1;
        var yHy = yv0 * Hy0 + yv1 * Hy1;
        var c = (1 + yHy * rho) * rho;
        H = [
          H[0] - rho * (sx * Hy0 + Hy0 * sx) + c * sx * sx,
          H[1] - rho * (sx * Hy1 + Hy0 * sy) + c * sx * sy,
          H[2] - rho * (sy * Hy0 + Hy1 * sx) + c * sy * sx,
          H[3] - rho * (sy * Hy1 + Hy1 * sy) + c * sy * sy
        ];
      } else {
        H = [1, 0, 0, 1];
      }

      x = nx; y = ny; fx = nf;
      path.push([x, y]);
      if (Math.abs(sx) + Math.abs(sy) <= tol * 1e-2) { n++; break; }
    }

    return { x: x, y: y, fx: fx, n: n, path: path, ok: isFinite(fx) };
  }

  /**
   * Перемещение точки в допустимую область ограничений f_i(X) > 0
   * по градиенту φ(X) = Σ min(0, f_i(X)) (метод внутренней точки).
   * Возвращает {x, y, path, ok}; path — точки до попадания в область.
   */
  function moveFeasible(cons, x, y, step) {
    var path = [[x, y]];
    var margin = 1e-5;

    function values(px, py) {
      var out = new Array(cons.length);
      for (var i = 0; i < cons.length; i++) out[i] = cons[i](px, py);
      return out;
    }
    function gap(px, py) {
      var arr = values(px, py), s = 0;
      for (var i = 0; i < arr.length; i++) {
        if (!isFinite(arr[i])) return -Infinity;
        var g = arr[i] - margin;
        if (g < 0) s += g;
      }
      return s;
    }
    function inside(px, py) {
      var arr = values(px, py);
      for (var i = 0; i < arr.length; i++) {
        if (!isFinite(arr[i]) || arr[i] <= margin) return false;
      }
      return true;
    }

    if (inside(x, y)) return { x: x, y: y, path: path, ok: true };

    var startStep = step > 0 ? Math.max(step, 0.1) : 0.1;

    for (var it = 0; it < 300; it++) {
      if (inside(x, y)) return { x: x, y: y, path: path, ok: true };

      var arr = values(x, y);
      var phi0 = gap(x, y);
      if (!isFinite(phi0)) break;

      var gx = 0, gy = 0;
      for (var i = 0; i < cons.length; i++) {
        if (!(arr[i] < margin)) continue;
        var g = gradSafe(cons[i], x, y, 1e-5);
        if (isFinite(g[0]) && isFinite(g[1])) { gx += g[0]; gy += g[1]; }
      }
      var gn = Math.sqrt(gx * gx + gy * gy);
      if (!(gn > 0)) break;

      var ux = gx / gn, uy = gy / gn;
      var s = startStep, moved = false;
      for (var k = 0; k < 60; k++) {
        var nx = x + s * ux, ny = y + s * uy;
        var np = gap(nx, ny);
        if (isFinite(np) && np > phi0 + 1e-12) {
          x = nx; y = ny; moved = true; break;
        }
        s *= 0.5;
      }
      if (!moved) break;
      path.push([x, y]);
    }

    var finalVals = values(x, y);
    var ok = true;
    for (var j = 0; j < finalVals.length; j++) {
      if (!isFinite(finalVals[j]) || finalVals[j] <= 0) { ok = false; break; }
    }
    return { x: x, y: y, path: path, ok: ok };
  }

  /**
   * Минимум f вдоль направления dir = [dx, dy] из точки (x, y).
   * Направление нормируется, поэтому h — расстояние в плоскости.
   * Возвращает {x, y, fx, h, ok}; ok = false — сдвинуться не удалось.
   */
  function lineMin(f, x, y, dir, step, eps) {
    var len = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1]);
    if (!(len > 0) || !isFinite(len)) return { x: x, y: y, h: 0, ok: false };

    var ux = dir[0] / len, uy = dir[1] / len;
    var r = lineSearch(function (h) {
      return f(x + h * ux, y + h * uy);
    }, step, eps);

    var nx = x + r.h * ux, ny = y + r.h * uy;
    if (!isFinite(nx) || !isFinite(ny) || !isFinite(r.fh)) {
      return { x: x, y: y, h: 0, ok: false };
    }
    return { x: nx, y: ny, fx: r.fh, h: r.h, ok: true };
  }

  //Проредить ломаную: на графике не нужны тысячи точек.
  function thin(points, max) {
    if (!points || points.length <= max) return points;
    var step = Math.ceil(points.length / max);
    var out = [];
    for (var i = 0; i < points.length; i += step) out.push(points[i]);
    if (out[out.length - 1] !== points[points.length - 1]) {
      out.push(points[points.length - 1]);
    }
    return out;
  }

  //Общая проверка параметров задач на плоскости: точка и точность.
  function check2d(p) {
    if (!isFinite(p.x0) || !isFinite(p.y0)) {
      return 'задайте числовые координаты начальной точки';
    }
    if (!isFinite(p.eps) || !(p.eps > 0)) {
      return 'точность ε должна быть положительным числом';
    }
    return null;
  }

  //Шаг одномерного поиска проверяют только методы, которые его используют.
  function checkStep(p) {
    if (!isFinite(p.step) || !(p.step > 0)) {
      return 'шаг поиска должен быть положительным числом';
    }
    return null;
  }

  Opt.util.golden = golden;
  Opt.util.lineSearch = lineSearch;
  Opt.util.lineMin = lineMin;
  Opt.util.grad = grad;
  Opt.util.gradSafe = gradSafe;
  Opt.util.minimize2d = minimize2d;
  Opt.util.moveFeasible = moveFeasible;
  Opt.util.thin = thin;
  Opt.util.check2d = check2d;
  Opt.util.checkStep = checkStep;
})(window);
