/* plot.js — управление графиком.
   Метод оптимизации не работает с Plotly напрямую: он вызывает примитивы
   band / dot / trace / guide / result, а Plot собирает из них один кадр.
   Так метод сам рисует пройденный путь, а вид графика задаётся его конфигом. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};
  var E = Opt.dom.E;

  var DEFAULTS = {
    kind: 'curve1d',   // curve1d — график f(x); field2d — линии уровня f(x₁, x₂)
    samples: 480,      // точек на кривой (curve1d)
    grid: 96,          // узлов сетки по каждой оси (field2d)
    contours: 22,      // число линий уровня (field2d)
    pad: 0.12,         // поля по краям области (curve1d)
    radius: 2.5,       // половина стороны окна вокруг начальной точки (field2d)
    base: true         // покзывать базувою кривую (curve1d)
  };

  /* Plotly не принимает градиент из --accent, поэтому у элементов графика
     свои сплошные цвета (они же используются в легенде через CSS). */
  function readTokens() {
    var s = getComputedStyle(document.documentElement);
    function v(name, fallback) { return s.getPropertyValue(name).trim() || fallback; }
    return {
      ink:    v('--plot-ink', '#3a4249'),
      line:   v('--plot-line', '#2b3238'),
      muted:  v('--plot-muted', '#4d555d'),
      grid:   v('--shade-08', 'rgba(0,0,0,.08)'),
      zero:   v('--shade-20', 'rgba(0,0,0,.2)'),
      axis:   v('--shade-28', 'rgba(0,0,0,.28)'),
      band:   v('--plot-accent', '#c46f21'),
      discard:v('--plot-discard', '#7d848c'),
      probe:  v('--plot-probe', '#5f666e'),
      path:   v('--plot-path', '#b5611a'),
      result: v('--plot-result', '#c46f21'),
      step:   v('--plot-step', '#2f8f83'),
      roll:   v('--plot-roll', '#7a5aa6'),
      boundary: v('--plot-boundary', '#4483cc')
    };
  }

  function hexToRgba(color, alpha) {
    var c = String(color).trim();
    if (c.charAt(0) !== '#') return c;
    var h = c.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6) return c;
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp01(v) { return v == null ? 1 : Math.max(0, Math.min(1, v)); }

  /* Нулевая линия уровня функции g(x, y) на сетке: отрезки, которые
     получаются при пересечении g = 0 с ячейками (marching squares).
     Используется для границ ограничений f_i(x) = 0. */
  function marchZero(g, xs, ys) {
    var nx = xs.length, ny = ys.length;
    var vals = new Array(ny);
    var i, j;
    for (j = 0; j < ny; j++) {
      var row = new Array(nx);
      for (i = 0; i < nx; i++) {
        var v = g(xs[i], ys[j]);
        row[i] = isFinite(v) ? v : null;
      }
      vals[j] = row;
    }

    function cross(ax, ay, av, bx, by, bv) {
      if (av == null || bv == null) return null;
      if ((av < 0 && bv < 0) || (av >= 0 && bv >= 0)) return null;
      var t = av / (av - bv);
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }

    var segs = [];
    for (j = 0; j < ny - 1; j++) {
      for (i = 0; i < nx - 1; i++) {
        var x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
        var v00 = vals[j][i], v10 = vals[j][i + 1];
        var v11 = vals[j + 1][i + 1], v01 = vals[j + 1][i];
        if (v00 == null || v10 == null || v11 == null || v01 == null) continue;

        var e0 = cross(x0, y0, v00, x1, y0, v10);   //нижняя сторона
        var e1 = cross(x1, y0, v10, x1, y1, v11);   //правая
        var e2 = cross(x1, y1, v11, x0, y1, v01);   //верхняя
        var e3 = cross(x0, y1, v01, x0, y0, v00);   //левая
        var pts = [];
        if (e0) pts.push(e0);
        if (e1) pts.push(e1);
        if (e2) pts.push(e2);
        if (e3) pts.push(e3);

        if (pts.length === 2) {
          segs.push([pts[0], pts[1]]);
        } else if (pts.length === 4) {
          if (v00 < 0) { segs.push([e0, e3]); segs.push([e1, e2]); }
          else         { segs.push([e0, e1]); segs.push([e2, e3]); }
        }
      }
    }
    return segs;
  }

  //------------------------------------------------------------------

  function Plot(host, legendHost) {
    this.host = host;
    this.legendHost = legendHost || null;
    this.t = readTokens();
    this.spec = Object.assign({}, DEFAULTS);
    this.ctx = {};
    this.items = null;
  }

  //Подготовить график под метод: spec — конфиг метода, ctx — {f, p}.
  Plot.prototype.setup = function (spec, ctx) {
    this.spec = Object.assign({}, DEFAULTS, spec || {});
    this.ctx = ctx || {};
    this.clearPath();
    this.renderLegend();
    this.render();
    return this;
  };

  Plot.prototype.clearPath = function () {
    this.items = {
      bands: [], guides: [], dots: [], traces: [], segments: [],
      polys: [], curves: [], regions: [], view: null, result: null,
      labels: []
    };
    return this;
  };

  Plot.prototype.tone = function (name) {
    var t = this.t;
    switch (name) {
      case 'discard': return t.discard;
      case 'probe':   return t.probe;
      case 'path':    return t.path;
      case 'guide':   return t.path;
      case 'level':   return t.muted;
      case 'simplex': return t.discard;
      case 'result':  return t.result;
      case 'step':    return t.step;
      case 'debug':   return t.step;   //псевдоним для отладочных шагов
      case 'roll':    return t.roll;
      case 'boundary': return t.boundary;
      case 'feasible': return t.boundary;
      default:        return t.band;
    }
  };

  //Область по X: по умолчанию отрезок [a0, b0] из параметров метода.
  Plot.prototype.domain = function () {
    var p = (this.ctx && this.ctx.p) || {};
    var d = this.spec.domain ? this.spec.domain(p) : [p.a0, p.b0];
    if (!Array.isArray(d) || !isFinite(d[0]) || !isFinite(d[1]) || d[0] === d[1]) d = [-1, 1];
    var w = d[1] - d[0];
    var pad = this.spec.pad == null ? DEFAULTS.pad : this.spec.pad;
    return [d[0] - pad * w, d[1] + pad * w];
  };

  Plot.prototype.sample = function () {
    var f = this.ctx.f;
    var dom = this.domain();
    var n = this.spec.samples || DEFAULTS.samples;
    var xs = new Array(n + 1);
    var ys = new Array(n + 1);
    for (var i = 0; i <= n; i++) {
      var x = dom[0] + (dom[1] - dom[0]) * i / n;
      xs[i] = x;
      ys[i] = f(x);
    }
    return { xs: xs, ys: ys, lo: dom[0], hi: dom[1] };
  };

  //---------------------- примитивы для метода ----------------------

  //Отрезок локализации / отброшенная часть: вертикальная полоса.
  Plot.prototype.band = function (x0, x1, tone, opts) {
    if (!isFinite(x0) || !isFinite(x1)) return this;
    this.items.bands.push({
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      tone: tone || 'band',
      progress: opts && opts.progress
    });
    return this;
  };

  //Точка на графике: проба, вершина, повторно используемая точка.
  Plot.prototype.dot = function (x, y, tone, opts) {
    if (!isFinite(x) || !isFinite(y)) return this;
    this.items.dots.push({
      x: x,
      y: y,
      tone: tone || 'probe',
      progress: opts && opts.progress,
      symbol: opts && opts.symbol,
      size: opts && opts.size
    });
    return this;
  };

  /* Путь метода: ломаная через точки [[x, y], ...].
     Для curve1d это (x, f(x)); для field2d — точки плоскости (x₁, x₂).
     opts: width, dash, opacity, markers (false — без точек, число — размер
     маркера), markerSize, symbol. По умолчанию — линия с маркерами. */
  Plot.prototype.trace = function (points, tone, opts) {
    if (!points || !points.length) return this;
    opts = opts || {};
    this.items.traces.push({
      points: points,
      tone: tone || 'path',
      progress: opts.progress,
      width: opts.width,
      dash: opts.dash,
      opacity: opts.opacity,
      markers: opts.markers,
      markerSize: opts.markerSize,
      symbol: opts.symbol
    });
    return this;
  };

  /* Отрезок между двумя точками: шаг одномерного поиска, направление,
     след скатывания в овраг. Несколько отрезков одного стиля собираются
     в одну ломаную с разрывами, поэтому их может быть много.
     opts: width, dash, opacity, markers (false по умолчанию; число или true —
     ставить точки на концах), markerSize, symbol, progress. */
  Plot.prototype.segment = function (x0, y0, x1, y1, tone, opts) {
    if (!isFinite(x0) || !isFinite(y0) || !isFinite(x1) || !isFinite(y1)) return this;
    opts = opts || {};
    this.items.segments.push({
      x0: x0, y0: y0, x1: x1, y1: y1,
      tone: tone || 'step',
      progress: opts.progress,
      width: opts.width,
      dash: opts.dash,
      opacity: opts.opacity,
      markers: opts.markers,
      markerSize: opts.markerSize,
      symbol: opts.symbol
    });
    return this;
  };

  //Замкнутый многоугольник (симплекс): точки [[x₁, x₂], ...].
  Plot.prototype.poly = function (points, tone, opts) {
    if (!points || points.length < 3) return this;
    this.items.polys.push({
      points: points,
      tone: tone || 'simplex',
      progress: opts && opts.progress
    });
    return this;
  };

  //Залитая область (допустимая область задачи): выпуклый многоугольник.
  Plot.prototype.region = function (points, tone, opts) {
    if (!points || points.length < 3) return this;
    this.items.regions.push({
      points: points,
      tone: tone || 'feasible',
      progress: opts && opts.progress
    });
    return this;
  };

  /* Нулевая линия уровня функции ограничения g(x₁, x₂) = 0.
     Строится по сетке при отрисовке, поэтому не зависит от окна. */
  Plot.prototype.curve = function (fn, tone, opts) {
    if (typeof fn !== 'function') return this;
    opts = opts || {};
    this.items.curves.push({
      fn: fn,
      tone: tone || 'boundary',
      width: opts.width,
      dash: opts.dash,
      opacity: opts.opacity
    });
    return this;
  };

  /* Явное окно графика: [xmin, xmax], [ymin, ymax].
     opts.exact — показывать окно ровно как задано (без полей и роста). */
  Plot.prototype.setView = function (xr, yr, opts) {
    if (!xr || !yr || xr.length !== 2 || yr.length !== 2) return this;
    if (!isFinite(xr[0]) || !isFinite(xr[1]) || !isFinite(yr[0]) || !isFinite(yr[1])) return this;
    this.items.view = {
      x: [xr[0], xr[1]],
      y: [yr[0], yr[1]],
      exact: !!(opts && opts.exact)
    };
    return this;
  };

  Plot.prototype.guide = function (x, tone, opts) {
    if (!isFinite(x)) return this;
    this.items.guides.push({ x: x, tone: tone || 'guide', progress: opts && opts.progress });
    return this;
  };

  //Найденный минимум: точка, вертикальная линия и подпись.
  Plot.prototype.result = function (x, y) {
    if (!isFinite(x) || !isFinite(y)) return this;
    this.items.result = { x: x, y: y };
    return this;
  };

  Plot.prototype.label = function (x, y, text, opts) {
    if (!isFinite(x) || !isFinite(y) || !text) return this;
    this.items.labels.push({ x: x, y: y, text: String(text), opts: opts || {} });
    return this;
  };

  //--------------------------- отрисовка ----------------------------

  //Оформление ломаной по её opts; одинаково для curve1d и field2d.
  Plot.prototype.traceData = function (tr) {
    var color = this.tone(tr.tone);
    var alpha = tr.opacity == null ? 1 : tr.opacity;
    var stroke = alpha === 1 ? color : hexToRgba(color, alpha);
    var hasMarkers = tr.markers !== false;
    var markerSize = typeof tr.markers === 'number'
      ? tr.markers
      : (tr.markerSize || 4.2);
    var out = {
      x: tr.points.map(function (pt) { return pt[0]; }),
      y: tr.points.map(function (pt) { return pt[1]; }),
      type: 'scatter',
      mode: hasMarkers ? 'lines+markers' : 'lines',
      line: { color: stroke, width: tr.width || 1.8, dash: tr.dash || 'solid' },
      hoverinfo: 'skip',
      showlegend: false
    };
    if (hasMarkers) {
      out.marker = {
        color: stroke,
        size: markerSize,
        symbol: tr.symbol || 'circle',
        opacity: 0.85
      };
    }
    return out;
  };

  /* Отрезки: группируем по стилю и ставим между ними null, чтобы Plotly
     не соединял конец одного шага с началом следующего. */
  Plot.prototype.renderSegments = function (data) {
    if (!this.items.segments.length) return;
    var groups = new Map();
    this.items.segments.forEach(function (s) {
      var pr = Math.round(clamp01(s.progress) * 4) / 4;
      var key = [s.tone, s.width, s.dash, s.opacity, s.markers,
                 s.markerSize, s.symbol, pr].join('|');
      if (!groups.has(key)) {
        groups.set(key, {
          tone: s.tone, width: s.width, dash: s.dash, opacity: s.opacity,
          markers: s.markers, markerSize: s.markerSize, symbol: s.symbol,
          progress: pr, xs: [], ys: []
        });
      }
      var g = groups.get(key);
      g.xs.push(s.x0, s.x1, null);
      g.ys.push(s.y0, s.y1, null);
    });
    groups.forEach(function (g) {
      var color = this.tone(g.tone);
      var alpha = (g.opacity == null ? 1 : g.opacity) * lerp(0.35, 1, g.progress);
      var stroke = hexToRgba(color, alpha);
      var hasMarkers = g.markers === true || typeof g.markers === 'number';
      var markerSize = typeof g.markers === 'number'
        ? g.markers
        : (g.markerSize || 3.2);
      var out = {
        x: g.xs, y: g.ys,
        type: 'scatter',
        mode: hasMarkers ? 'lines+markers' : 'lines',
        line: { color: stroke, width: g.width || 1.3, dash: g.dash || 'solid' },
        hoverinfo: 'skip',
        showlegend: false
      };
      if (hasMarkers) {
        out.marker = {
          color: stroke,
          size: markerSize,
          symbol: g.symbol || 'circle',
          opacity: 0.9
        };
      }
      data.push(out);
    }, this);
  };

  Plot.prototype.render = function () {
    var host = this.host;
    if (!window.Plotly) {
      host.innerHTML = '<div class="plot-missing">plotly.js не загружен</div>';
      return;
    }
    if (this.spec.kind === 'field2d') this.render2d();
    else this.render1d();
  };

  Plot.prototype.render1d = function () {
    var host = this.host;
    var t = this.t;
    var items = this.items;
    var data = [];
    var shapes = [];
    var annotations = [];

    var dom = this.domain();
    
    if (this.spec.base !== false) {
      var curve = this.sample();
      data.push({
        x: curve.xs,
        y: curve.ys,
        type: 'scatter',
        mode: 'lines',
        line: { color: t.line, width: 2.4 },
        hoverinfo: 'skip',
        showlegend: false
      });
    }

    /* Полосы: старые итерации светлее, последние плотнее,
       поэтому видно, как отрезок стягивается к минимуму. */
    items.bands.forEach(function (b) {
      var pr = clamp01(b.progress);
      var alpha = b.tone === 'discard'
        ? lerp(0.03, 0.09, pr)
        : lerp(0.015, 0.05, pr);
      shapes.push({
        type: 'rect', xref: 'x', yref: 'paper',
        x0: b.x0, x1: b.x1, y0: 0, y1: 1,
        fillcolor: hexToRgba(this.tone(b.tone), alpha),
        line: { width: 0 },
        layer: 'below'
      });
    }, this);

    //Отладочные отрезки и путь: ломаная с точками, чтобы читался порядок шагов.
    this.renderSegments(data);
    items.traces.forEach(function (tr) {
      data.push(this.traceData(tr));
    }, this);

    //Точки группируем по тону и форме: у Plotly цвет задаётся массивом.
    var groups = new Map();
    items.dots.forEach(function (d) {
      var key = d.tone + '|' + (d.symbol || '') + '|' + (d.size || '');
      if (!groups.has(key)) {
        groups.set(key, { tone: d.tone, symbol: d.symbol, size: d.size, xs: [], ys: [], colors: [] });
      }
      var g = groups.get(key);
      var alpha = lerp(0.4, 1, clamp01(d.progress));
      g.xs.push(d.x);
      g.ys.push(d.y);
      g.colors.push(hexToRgba(this.tone(d.tone), alpha));
    }, this);

    groups.forEach(function (g) {
      data.push({
        x: g.xs,
        y: g.ys,
        type: 'scatter',
        mode: 'markers',
        marker: {
          color: g.colors,
          size: g.size || 5,
          symbol: g.symbol || 'circle',
          line: {
            color: this.tone(g.tone),
            width: g.symbol && g.symbol.indexOf('open') >= 0 ? 1.4 : 0
          }
        },
        hoverinfo: 'skip',
        showlegend: false
      });
    }, this);

    //Направляющие.
    items.guides.forEach(function (g) {
      shapes.push({
        type: 'line', xref: 'x', yref: 'paper',
        x0: g.x, x1: g.x, y0: 0, y1: 1,
        line: { color: hexToRgba(this.tone(g.tone), 0.55), width: 1.3, dash: 'dot' },
        layer: 'above'
      });
    }, this);

    //Результат.
    var r = items.result;
    if (r) {
      shapes.push({
        type: 'line', xref: 'x', yref: 'paper',
        x0: r.x, x1: r.x, y0: 0, y1: 1,
        line: { color: hexToRgba(t.result, 0.8), width: 1.6, dash: 'dot' },
        layer: 'above'
      });
      data.push({
        x: [r.x], y: [r.y],
        type: 'scatter', mode: 'markers',
        marker: { color: t.result, size: 11, line: { color: t.line, width: 1.5 } },
        hoverinfo: 'skip',
        showlegend: false
      });
      annotations.push({
        x: r.x, y: r.y,
        text: 'x* = ' + Opt.util.num(r.x, Math.max(5, Opt.util.digits(this.ctx.p && this.ctx.p.eps))),
        showarrow: false,
        xanchor: 'left', yanchor: 'bottom',
        xshift: 12, yshift: 8,
        font: { family: 'Segoe UI, Arial', size: 10, color: t.muted },
        bgcolor: 'rgba(255,255,255,0.6)',
        borderpad: 2
      });
    }

    items.labels.forEach(function (lb) {
      annotations.push({
        x: lb.x, y: lb.y,
        text: lb.text,
        showarrow: false,
        xanchor: lb.opts.xanchor || 'left',
        yanchor: lb.opts.yanchor || 'bottom',
        xshift: lb.opts.xshift == null ? 8 : lb.opts.xshift,
        yshift: lb.opts.yshift == null ? 6 : lb.opts.yshift,
        font: { family: 'Segoe UI, Arial', size: 10,
                color: lb.opts.color || t.muted },
        bgcolor: lb.opts.bgcolor || 'rgba(255,255,255,0.6)',
        borderpad: 2
      });
    });

    var layout = {
      margin: { l: 44, r: 14, t: 12, b: 30 },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      showlegend: false,
      font: { family: 'Segoe UI, Arial', size: 10, color: t.ink },
      xaxis: {
        range: [dom[0], dom[1]],
        gridcolor: t.grid,
        zerolinecolor: t.zero,
        linecolor: t.axis
      },
      yaxis: {
        gridcolor: t.grid,
        zerolinecolor: t.zero,
        linecolor: t.axis
      },
      shapes: shapes,
      annotations: annotations,
      clickanywhere: true
    };

    Plotly.react(host, data, layout, { displayModeBar: false, responsive: true });
  };

  //------------------- график линий уровня (field2d) ------------------

  /* Окно по обеим осям: базовое из конфига/параметров, расширенное так,
     чтобы в него попал весь пройденный путь. */
  Plot.prototype.view2d = function () {
    var p = (this.ctx && this.ctx.p) || {};
    var base = this.items.view || (this.spec.view ? this.spec.view(p) : null);
    if (base && base.exact) return { x: base.x.slice(), y: base.y.slice() };
    var cx = isFinite(p.x0) ? p.x0 : 0;
    var cy = isFinite(p.y0) ? p.y0 : 0;
    var r = this.spec.radius == null ? DEFAULTS.radius : this.spec.radius;

    var bx = (base && base.x) || [cx - r, cx + r];
    var by = (base && base.y) || [cy - r, cy + r];

    var x0 = bx[0], x1 = bx[1], y0 = by[0], y1 = by[1];
    if (!isFinite(x0) || !isFinite(x1) || x0 === x1) { x0 = cx - r; x1 = cx + r; }
    if (!isFinite(y0) || !isFinite(y1) || y0 === y1) { y0 = cy - r; y1 = cy + r; }

    function grow(pt) {
      if (!pt || !isFinite(pt[0]) || !isFinite(pt[1])) return;
      x0 = Math.min(x0, pt[0]); x1 = Math.max(x1, pt[0]);
      y0 = Math.min(y0, pt[1]); y1 = Math.max(y1, pt[1]);
    }

    this.items.dots.forEach(function (d) { grow([d.x, d.y]); });
    this.items.traces.forEach(function (tr) { tr.points.forEach(grow); });
    this.items.segments.forEach(function (s) {
      grow([s.x0, s.y0]); grow([s.x1, s.y1]);
    });
    this.items.polys.forEach(function (pl) { pl.points.forEach(grow); });
    this.items.regions.forEach(function (rg) { rg.points.forEach(grow); });
    if (this.items.result) grow([this.items.result.x, this.items.result.y]);

    var wx = Math.max(x1 - x0, 1e-6), wy = Math.max(y1 - y0, 1e-6);
    var pad = 0.1;
    return { x: [x0 - pad * wx, x1 + pad * wx], y: [y0 - pad * wy, y1 + pad * wy] };
  };

  Plot.prototype.render2d = function () {
    var host = this.host, t = this.t, items = this.items;
    var f = this.ctx.f;
    var view = this.view2d();
    var n = this.spec.grid || DEFAULTS.grid;

    var xs = new Array(n + 1), ys = new Array(n + 1);
    var i, j;
    for (i = 0; i <= n; i++) xs[i] = view.x[0] + (view.x[1] - view.x[0]) * i / n;
    for (j = 0; j <= n; j++) ys[j] = view.y[0] + (view.y[1] - view.y[0]) * j / n;

    var z = new Array(n + 1);
    for (j = 0; j <= n; j++) {
      var row = new Array(n + 1);
      for (i = 0; i <= n; i++) {
        var v = f(xs[i], ys[j]);
        row[i] = isFinite(v) ? v : null;
      }
      z[j] = row;
    }

    var data = [], annotations = [];

    /* Линии уровня. Розенброк меняется на четыре порядка, и равномерные
       уровни проходят мимо оврага: их шаг определяется самым дальним углом.
       Поэтому режим «авто» выбирает логарифмическую расстановку, когда
       разброс значений слишком велик, а «равномерно» и «гуще у минимума»
       можно задать в настройках вручную. */
    var zmin = Infinity, zmax = -Infinity, vals = [];
    z.forEach(function (row) {
      row.forEach(function (v) {
        if (v == null) return;
        if (v < zmin) zmin = v;
        if (v > zmax) zmax = v;
        vals.push(v);
      });
    });

    var settings = Opt.settings && Opt.settings.values;
    var mode = (settings && settings.levels) || 'auto';
    var count = (settings && settings.contours) || this.spec.contours || DEFAULTS.contours;
    var lc = hexToRgba(t.muted, 0.55);

    if (vals.length && zmax > zmin) {
      if (mode === 'auto') {
        vals.sort(function (a, b) { return a - b; });
        var q = vals[Math.floor(0.05 * (vals.length - 1))];
        mode = zmax > 200 * Math.max(q, 1e-12) ? 'log' : 'even';
      }

      /* Логарифм — монотонное преобразование: линии уровня у него те же,
         но равномерные уровни по ln z дают сгущение у минимума. */
      var zz = z;
      if (mode === 'log') {
        var d = Math.max((zmax - zmin) * 1e-4, 1e-12);
        zz = z.map(function (row) {
          return row.map(function (v) {
            return v == null ? null : Math.log(v - zmin + d);
          });
        });
      }

      data.push({
        x: xs, y: ys, z: zz,
        type: 'contour',
        ncontours: count,
        contours: { coloring: 'lines', showlabels: false },
        /* Один цвет на все линии: иначе Plotly красит уровни радугой
           и добавляет шкалу. */
        colorscale: [[0, lc], [1, lc]],
        line: { color: lc, width: 1 },
        showscale: false,
        hoverinfo: 'skip',
        showlegend: false
      });
    }

    //допустимая область: залитый многоугольник поверх линий уровня
    items.regions.forEach(function (rg) {
      var pr = clamp01(rg.progress);
      var pts = rg.points.concat([rg.points[0]]);
      data.push({
        x: pts.map(function (q) { return q[0]; }),
        y: pts.map(function (q) { return q[1]; }),
        type: 'scatter',
        mode: 'lines',
        fill: 'toself',
        fillcolor: hexToRgba(this.tone(rg.tone), lerp(0.07, 0.13, pr)),
        line: { color: hexToRgba(this.tone(rg.tone), 0.85), width: 1.3 },
        hoverinfo: 'skip',
        showlegend: false
      });
    }, this);

    //границы ограничений: нулевые линии уровня g(x₁, x₂) = 0
    items.curves.forEach(function (cv) {
      var segs = marchZero(cv.fn, xs, ys);
      if (!segs.length) return;
      var stroke = hexToRgba(this.tone(cv.tone), cv.opacity == null ? 0.9 : cv.opacity);
      var cx = [], cy = [];
      segs.forEach(function (s) {
        cx.push(s[0][0], s[1][0], null);
        cy.push(s[0][1], s[1][1], null);
      });
      data.push({
        x: cx, y: cy,
        type: 'scatter', mode: 'lines',
        line: { color: stroke, width: cv.width || 1.6, dash: cv.dash || 'solid' },
        hoverinfo: 'skip',
        showlegend: false
      });
    }, this);

    //симплексы: старые шаги светлее, последние плотнее
    items.polys.forEach(function (pl) {
      var pr = clamp01(pl.progress);
      var pts = pl.points.concat([pl.points[0]]);
      data.push({
        x: pts.map(function (q) { return q[0]; }),
        y: pts.map(function (q) { return q[1]; }),
        type: 'scatter',
        mode: 'lines',
        fill: 'toself',
        fillcolor: hexToRgba(this.tone(pl.tone), lerp(0.015, 0.06, pr)),
        line: { color: hexToRgba(this.tone(pl.tone), lerp(0.7, 1, pr)), width: 1 },
        hoverinfo: 'skip',
        showlegend: false
      });
    }, this);

    //отладочные отрезки и путь
    this.renderSegments(data);
    items.traces.forEach(function (tr) {
      data.push(this.traceData(tr));
    }, this);

    //точки группируем по тону и форме
    var groups = new Map();
    items.dots.forEach(function (d) {
      var key = d.tone + '|' + (d.symbol || '') + '|' + (d.size || '');
      if (!groups.has(key)) {
        groups.set(key, { tone: d.tone, symbol: d.symbol, size: d.size, xs: [], ys: [], colors: [] });
      }
      var g = groups.get(key);
      g.xs.push(d.x);
      g.ys.push(d.y);
      g.colors.push(hexToRgba(this.tone(d.tone), lerp(0.4, 1, clamp01(d.progress))));
    }, this);

    groups.forEach(function (g) {
      data.push({
        x: g.xs, y: g.ys,
        type: 'scatter', mode: 'markers',
        marker: {
          color: g.colors,
          size: g.size || 5,
          symbol: g.symbol || 'circle',
          line: {
            color: this.tone(g.tone),
            width: g.symbol && g.symbol.indexOf('open') >= 0 ? 1.4 : 0
          }
        },
        hoverinfo: 'skip',
        showlegend: false
      });
    }, this);

    //найденный минимум
    var r = items.result;
    if (r) {
      data.push({
        x: [r.x], y: [r.y],
        type: 'scatter', mode: 'markers',
        marker: { color: t.result, size: 11, line: { color: t.line, width: 1.5 } },
        hoverinfo: 'skip',
        showlegend: false
      });
      var dg = Math.max(4, Opt.util.digits(this.ctx.p && this.ctx.p.eps));
      /* Подпись не должна вылезать за поле графика: у правого края
         прижимаем её влево, у верхнего — вниз. */
      var rx = (r.x - view.x[0]) / Math.max(1e-9, view.x[1] - view.x[0]);
      var ry = (r.y - view.y[0]) / Math.max(1e-9, view.y[1] - view.y[0]);
      var toLeft = rx > 0.55, toBottom = ry > 0.62;
      annotations.push({
        x: r.x, y: r.y,
        text: 'X* = (' + Opt.util.num(r.x, dg) + '; ' + Opt.util.num(r.y, dg) + ')',
        showarrow: false,
        xanchor: toLeft ? 'right' : 'left',
        yanchor: toBottom ? 'top' : 'bottom',
        xshift: toLeft ? -12 : 12,
        yshift: toBottom ? -8 : 8,
        font: { family: 'Segoe UI, Arial', size: 10, color: t.muted },
        bgcolor: 'rgba(255,255,255,0.6)',
        borderpad: 2
      });
    }

    var layout = {
      margin: { l: 44, r: 14, t: 12, b: 30 },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      showlegend: false,
      font: { family: 'Segoe UI, Arial', size: 10, color: t.ink },
      xaxis: {
        range: view.x,
        gridcolor: t.grid,
        zerolinecolor: t.zero,
        linecolor: t.axis
      },
      yaxis: {
        range: view.y,
        gridcolor: t.grid,
        zerolinecolor: t.zero,
        linecolor: t.axis
      },
      annotations: annotations,
      clickanywhere: true
    };

    Plotly.react(host, data, layout, { displayModeBar: false, responsive: true });
  };

  Plot.prototype.commit = function () {
    this.render();
    return this;
  };

  Plot.prototype.resize = function () {
    if (window.Plotly && this.host) Plotly.Plots.resize(this.host);
  };

  Plot.prototype.renderLegend = function () {
    if (!this.legendHost) return;
    this.legendHost.innerHTML = '';
    var legend = this.spec.legend || [];
    if (!legend.length) return;
    legend.forEach(function (item) {
      this.legendHost.append(
        E('span', { class: 'legend-item' },
          E('span', { class: 'legend-sw ' + item.tone }),
          item.label)
      );
    }, this);
  };

  Opt.Plot = Plot;
})(window);
