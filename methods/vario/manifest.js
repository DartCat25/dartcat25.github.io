/* manifest.js — список тем раздела «Вариационные задачи оптимизации».
   По нему строится сайдбар; файл метода подключается только при выборе темы.
   Чтобы добавить метод: строка здесь + methods/vario/<id>.js + methods/vario/<id>.md. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  Opt.manifest = [
    { id: 'euler-analytical', label: '3.1 Уравнение Эйлера (аналитика)', file: 'vario/euler-analytical.js' },
    { id: 'euler-shooting',   label: '3.2 Уравнение Эйлера (пристрелка)', file: 'vario/euler-shooting.js' },
    { id: 'euler-sweep',      label: '3.2 Уравнение Эйлера (прогонка)',   file: 'vario/euler-sweep.js' },
    { id: 'ritz-kantorovich', label: '3.2 Ритц и Канторович',            file: 'vario/ritz-kantorovich.js' },
    { id: 'local-variations', label: '3.3 Локальные вариации',           file: 'vario/local-variations.js' },
    { id: 'isoperimetric',    label: '3.1 Изопериметрическая задача',    file: 'vario/isoperimetric.js' }
  ];
})(window);
