//util.js — общие мелочи: форматирование чисел и проверка параметров.
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  function num(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    return Number(v).toFixed(digits == null ? 5 : digits);
  }

  //Сколько знаков показывать при данной точности: 0,01 -> 4, 0,0001 -> 6.
  function digits(eps) {
    if (!isFinite(eps) || eps <= 0) return 4;
    return Math.max(4, Math.min(12, Math.ceil(-Math.log10(eps)) + 2));
  }

  //Общая проверка параметров одномерных методов.
  function checkInterval(p) {
    if (!isFinite(p.a0) || !isFinite(p.b0)) return 'задайте числовые границы отрезка';
    if (!(p.a0 < p.b0)) return 'начало отрезка должно быть меньше конца';
    if (!isFinite(p.eps) || !(p.eps > 0)) return 'точность ε должна быть положительным числом';
    return null;
  }

  Opt.util = {
    num: num,
    digits: digits,
    checkInterval: checkInterval
  };
})(window);
