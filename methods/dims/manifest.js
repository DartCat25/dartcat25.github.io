/* manifest.js — список тем раздела «Конечномерные задачи оптимизации».
   По нему строится сайдбар; файл метода подключается только при выборе темы.
   Чтобы добавить метод: строка здесь + methods/dims/<id>.js + methods/dims/<id>.md. */
(function (root) {
  'use strict';

  var Opt = root.Opt = root.Opt || {};

  Opt.manifest = [
    { id: 'half',      label: '2.1 Половинное деление', file: 'dims/half.js' },
    { id: 'golden',    label: '2.2 «Золотое» сечение',  file: 'dims/golden.js' },
    { id: 'fibonacci', label: '2.3 Метод Фибоначчи',    file: 'dims/fibonacci.js' },
    { id: 'gauss',     label: '2.4 Гаусс — Зейдель',    file: 'dims/gauss.js' },
    { id: 'powell',    label: '2.5 Спуск Пауэлла',      file: 'dims/powell.js' },
    { id: 'simplex',   label: '2.6 Симплексный метод',  file: 'dims/simplex.js' },
    { id: 'steepest',  label: '2.7 Наискорейший спуск', file: 'dims/steepest.js' },
    { id: 'conjugate', label: '2.8 Сопряжённые градиенты', file: 'dims/conjugate.js' },
    { id: 'penalty',   label: '2.9 Штрафные функции',   file: 'dims/penalty.js' },
    { id: 'combined',  label: '2.10 Комбинированный метод', file: 'dims/combined.js' },
    { id: 'lp',        label: '2.11 Симплекс-метод ЛП', file: 'dims/lp.js' }
  ];
})(window);
