/* expr.js — разбор формулы f(x₁, x₂), введённой пользователем.
   Возвращает функцию от двух переменных; при ошибке — понятное сообщение
   с позицией, чтобы панель могла его показать. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  //функции одного аргумента
  var FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    exp: Math.exp, ln: Math.log, log: Math.log, lg: Math.log10,
    sqrt: Math.sqrt, abs: Math.abs, sign: Math.sign,
    floor: Math.floor, ceil: Math.ceil, round: Math.round
  };

  //функции двух аргументов
  var FUNCS2 = {
    pow: Math.pow, min: Math.min, max: Math.max, atan2: Math.atan2
  };

  //имена переменных: индекс в списке аргументов функции
  var VARS = { x1: 0, x2: 1, x: 0, y: 1 };

  var CONSTS = { pi: Math.PI, e: Math.E };

  //----------------------------- лексер -----------------------------

  function tokenize(src) {
    var s = String(src), out = [], i = 0;

    while (i < s.length) {
      var c = s.charAt(i);

      if (/\s/.test(c)) { i++; continue; }

      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s.charAt(i + 1)))) {
        var j = i, dot = false;
        while (j < s.length) {
          var d = s.charAt(j);
          if (/[0-9]/.test(d)) j++;
          else if (d === '.' && !dot) { dot = true; j++; }
          else break;
        }
        //экспонента: 1e-3, 2.5E+4
        if (/[eE]/.test(s.charAt(j)) && /[0-9+\-]/.test(s.charAt(j + 1))) {
          var k = j + 1;
          if (/[+\-]/.test(s.charAt(k))) k++;
          if (/[0-9]/.test(s.charAt(k))) {
            while (k < s.length && /[0-9]/.test(s.charAt(k))) k++;
            j = k;
          }
        }
        out.push({ t: 'num', v: parseFloat(s.slice(i, j)), at: i });
        i = j;
        continue;
      }

      if (/[A-Za-z_]/.test(c)) {
        var e = i + 1;
        while (e < s.length && /[A-Za-z0-9_]/.test(s.charAt(e))) e++;
        out.push({ t: 'name', v: s.slice(i, e), at: i });
        i = e;
        continue;
      }

      if ('+-*/^(),'.indexOf(c) >= 0) {
        out.push({ t: 'op', v: c, at: i });
        i++;
        continue;
      }

      return { error: 'непонятный символ «' + c + '» (позиция ' + (i + 1) + ')' };
    }

    return { tokens: out };
  }

  //----------------------------- парсер -----------------------------

  function Parser(tokens) {
    this.t = tokens;
    this.i = 0;
  }

  Parser.prototype.peek = function () { return this.t[this.i]; };
  Parser.prototype.op = function (v) {
    var t = this.peek();
    return t && t.t === 'op' && t.v === v;
  };
  Parser.prototype.take = function () { return this.t[this.i++]; };

  Parser.prototype.error = function (message, token) {
    var at = token ? token.at : (this.peek() ? this.peek().at : -1);
    var err = new Error(message + (at >= 0 ? ' (позиция ' + (at + 1) + ')' : ''));
    err.user = true;
    throw err;
  };

  //expr := term (('+'|'-') term)*
  Parser.prototype.expr = function () {
    var node = this.term();
    while (this.op('+') || this.op('-')) {
      var op = this.take().v;
      node = ['bin', op, node, this.term()];
    }
    return node;
  };

  //term := unary (('*'|'/'| неявное умножение) unary)*
  Parser.prototype.term = function () {
    var node = this.unary();
    for (;;) {
      if (this.op('*') || this.op('/')) {
        var op = this.take().v;
        node = ['bin', op, node, this.unary()];
        continue;
      }
      var t = this.peek();
      if (t && (t.t === 'num' || t.t === 'name' || (t.t === 'op' && t.v === '('))) {
        node = ['bin', '*', node, this.unary()];   //2x1, 3(x1+1)
        continue;
      }
      return node;
    }
  };

  //unary := ('-'|'+') unary | power
  Parser.prototype.unary = function () {
    if (this.op('-')) { this.take(); return ['un', '-', this.unary()]; }
    if (this.op('+')) { this.take(); return this.unary(); }
    return this.power();
  };

  //power := primary ('^' unary)? — правая ассоциативность
  Parser.prototype.power = function () {
    var node = this.primary();
    if (this.op('^')) {
      this.take();
      node = ['bin', '^', node, this.unary()];
    }
    return node;
  };

  Parser.prototype.primary = function () {
    var t = this.peek();
    if (!t) this.error('формула оборвалась');

    if (t.t === 'num') { this.take(); return ['num', t.v]; }

    if (t.t === 'op' && t.v === '(') {
      this.take();
      var inner = this.expr();
      if (!this.op(')')) this.error('не закрыта скобка');
      this.take();
      return inner;
    }

    if (t.t === 'name') {
      this.take();
      var name = t.v.toLowerCase();

      if (this.op('(')) {
        this.take();
        var args = [];
        if (!this.op(')')) {
          args.push(this.expr());
          while (this.op(',')) { this.take(); args.push(this.expr()); }
        }
        if (!this.op(')')) this.error('не закрыта скобка в вызове ' + name + '()');
        this.take();

        if (FUNCS[name]) {
          if (args.length !== 1) this.error('функция ' + name + '() ждёт один аргумент', t);
          return ['call1', name, args[0]];
        }
        if (FUNCS2[name]) {
          if (args.length !== 2) this.error('функция ' + name + '() ждёт два аргумента', t);
          return ['call2', name, args[0], args[1]];
        }
        return this.error('неизвестная функция «' + name + '»', t);
      }

      if (name in VARS) return ['var', VARS[name]];
      if (name in CONSTS) return ['num', CONSTS[name]];
      return this.error('неизвестное имя «' + t.v + '»', t);
    }

    return this.error('неожиданный символ «' + t.v + '»', t);
  };

  //--------------------------- вычисление ---------------------------

  function evaluate(node, a, b) {
    switch (node[0]) {
      case 'num':   return node[1];
      case 'var':   return node[1] === 0 ? a : b;
      case 'un':    return -evaluate(node[2], a, b);
      case 'bin':
        var x = evaluate(node[2], a, b), y = evaluate(node[3], a, b);
        switch (node[1]) {
          case '+': return x + y;
          case '-': return x - y;
          case '*': return x * y;
          case '/': return x / y;
          default:  return Math.pow(x, y);
        }
      case 'call1': return FUNCS[node[1]](evaluate(node[2], a, b));
      default:      return FUNCS2[node[1]](evaluate(node[2], a, b), evaluate(node[3], a, b));
    }
  }

  /**
   * compile(src) -> {f, error}
   * f(x1, x2) — обычная функция; ошибка разбора возвращается строкой,
   * чтобы вызывающий код сам решал, показывать её или бросать.
   */
  function compile(src) {
    var text = String(src == null ? '' : src).trim();
    if (!text) return { error: 'введите формулу функции' };

    var lex = tokenize(text);
    if (lex.error) return { error: lex.error };
    if (!lex.tokens.length) return { error: 'введите формулу функции' };

    var ast;
    try {
      var parser = new Parser(lex.tokens);
      ast = parser.expr();
      if (parser.i < parser.t.length) {
        var rest = parser.peek();
        return { error: 'лишний фрагмент «' + rest.v + '» (позиция ' + (rest.at + 1) + ')' };
      }
    } catch (err) {
      return { error: err.message };
    }

    return {
      f: function (x1, x2) { return evaluate(ast, x1, x2); }
    };
  }

  //Список выражений через «;» или перевод строки (ограничения).
  function compileList(src) {
    var parts = String(src == null ? '' : src).split(/[;\n]+/);
    var funcs = [];
    for (var i = 0; i < parts.length; i++) {
      var text = parts[i].trim();
      if (!text) continue;
      var c = compile(text);
      if (c.error) return { error: 'ограничение ' + (i + 1) + ': ' + c.error };
      funcs.push(c.f);
    }
    return { funcs: funcs };
  }

  //Линейная форма c0 + c1·x1 + c2·x2 по дереву разбора.
  function toLinear(node) {
    switch (node[0]) {
      case 'num': return [node[1], 0, 0];
      case 'var': return node[1] === 0 ? [0, 1, 0] : [0, 0, 1];
      case 'un': {
        var u = toLinear(node[2]);
        return u ? [-u[0], -u[1], -u[2]] : null;
      }
      case 'bin': {
        var a = toLinear(node[2]), b = toLinear(node[3]);
        if (!a || !b) return null;
        if (node[1] === '+') return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
        if (node[1] === '-') return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        if (node[1] === '*') {
          var ac = a[1] === 0 && a[2] === 0, bc = b[1] === 0 && b[2] === 0;
          if (ac) return [a[0] * b[0], a[0] * b[1], a[0] * b[2]];
          if (bc) return [b[0] * a[0], b[0] * a[1], b[0] * a[2]];
          return null;
        }
        if (node[1] === '/') {
          if (b[1] !== 0 || b[2] !== 0 || b[0] === 0) return null;
          return [a[0] / b[0], a[1] / b[0], a[2] / b[0]];
        }
        if (node[1] === '^') {
          if (b[1] !== 0 || b[2] !== 0) return null;
          if (b[0] === 0) return [1, 0, 0];
          if (b[0] === 1) return a;
          if (a[1] === 0 && a[2] === 0) return [Math.pow(a[0], b[0]), 0, 0];
          return null;
        }
        return null;
      }
      case 'call1':
      case 'call2': {
        var args = node[0] === 'call1' ? [node[2]] : [node[2], node[3]];
        for (var i = 0; i < args.length; i++) {
          var lin = toLinear(args[i]);
          if (!lin) return null;
          if (lin[1] !== 0 || lin[2] !== 0) return null;
        }
        return [evaluate(node, 0, 0), 0, 0];
      }
      default: return null;
    }
  }

  /* Линейное выражение (для симплекс-метода ЛП): {coef, error},
     coef = [c0, c1, c2]. */
  function compileLinear(src) {
    var text = String(src == null ? '' : src).trim();
    if (!text) return { error: 'введите выражение' };
    var lex = tokenize(text);
    if (lex.error) return { error: lex.error };
    if (!lex.tokens.length) return { error: 'введите выражение' };

    var ast;
    try {
      var parser = new Parser(lex.tokens);
      ast = parser.expr();
      if (parser.i < parser.t.length) {
        var rest = parser.peek();
        return { error: 'лишний фрагмент «' + rest.v + '» (позиция ' + (rest.at + 1) + ')' };
      }
    } catch (err) {
      return { error: err.message };
    }

    var coef = toLinear(ast);
    if (!coef) return { error: 'выражение должно быть линейным относительно x1 и x2' };
    return { coef: coef };
  }

  Opt.expr = {
    compile: compile,
    compileList: compileList,
    compileLinear: compileLinear
  };
})(window);
