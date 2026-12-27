// Генератор вопросов-ловушек. Вопросы случайны для КАЖДОГО раунда.
// Математические вопросы генерируются со случайными числами,
// ловушки выбираются из пула. Дубли вариантов ответов исключены.
const crypto = require('crypto');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function freshSeed() {
  return crypto.randomBytes(4).readUInt32BE(0);
}

function pickN(rnd, arr, n) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  }
  return out;
}

// Если два варианта совпали — сдвигаем второй, чтобы верный остался верным
function dedupOptions(options) {
  const seen = new Set();
  return options.map((v) => {
    let x = v;
    if (typeof x === 'number') {
      while (seen.has(x)) x += 1;
    }
    seen.add(x);
    return x;
  });
}

function hourWord(h) {
  if (h % 10 === 1 && h % 100 !== 11) return 'час';
  if ([2, 3, 4].includes(h % 10) && ![12, 13, 14].includes(h % 100)) return 'часа';
  return 'часов';
}

const ATTENTION = [
  (r) => {
    const a = 2 + Math.floor(r() * 8); // 2..9
    return {
      text: 'Сколько будет ' + a + ' + ' + a + ' × ' + a + '?',
      options: [a + a * a, (a + a) * a, a * a, a * 3],
      correct: 0,
    };
  },
  (r) => {
    const a = 5 + Math.floor(r() * 5);
    const b = 1 + Math.floor(r() * 3);
    const c = 1 + Math.floor(r() * 3);
    return {
      text: 'На дереве сидело ' + a + ' птиц, ' + b + ' улетело, потом ' + c + ' прилетело. Сколько стало?',
      options: [a - b + c, a + b + c, a - b, a + c],
      correct: 0,
    };
  },
  (r) => {
    const n = 4 + Math.floor(r() * 4);
    const k = 1 + Math.floor(r() * Math.min(3, n));
    return {
      text: 'Горело ' + n + ' свечей, ' + k + ' из них задули. Сколько свечей останется в итоге?',
      options: [k, n - k, n, n + k],
      correct: 0,
    };
  },
  (r) => {
    const h = 1 + Math.floor(r() * 3);
    return {
      text: 'Сколько секунд в ' + h + ' ' + hourWord(h) + '?',
      options: [3600 * h, 60 * h, 36000 * h, 600 * h],
      correct: 0,
    };
  },
  (r) => {
    const a = 3 + Math.floor(r() * 6);
    return {
      text: 'Сколько будет ' + a + ' × 1 + 0 × ' + (a + 1) + '?',
      options: [a, a + a + 1, a + 1, 0],
      correct: 0,
    };
  },
];

const TRICK = [
  () => ({
    text: 'Что тяжелее: килограмм пуха или килограмм железа?',
    options: ['Одинаково', 'Железо', 'Пух', 'Зависит от погоды'],
    correct: 0,
  }),
  () => ({
    text: 'Идёт дождь. Ты без зонта и головного убора. Как не намочить волосы?',
    options: ['Быть лысым', 'Бежать быстрее', 'Спрятаться под деревом', 'Ничего не делать'],
    correct: 0,
  }),
  () => ({
    text: 'Сколько раз в сутки стрелки часов совпадают?',
    options: ['22', '24', '12', '23'],
    correct: 0,
  }),
  () => ({
    text: 'Сколько месяцев в году имеют 28 дней?',
    options: ['Все 12', 'Только февраль', 'Одиннадцать', 'Четыре'],
    correct: 0,
  }),
  () => ({
    text: 'Ты обогнал бегуна, занимавшего второе место. На каком месте ты теперь?',
    options: ['Второе', 'Первое', 'Третье', 'Нельзя обогнать второго'],
    correct: 0,
  }),
  () => ({
    text: 'Каких камней нет в реке?',
    options: ['Сухих', 'Круглых', 'Мокрых', 'Маленьких'],
    correct: 0,
  }),
  () => ({
    text: 'Ты — пилот самолёта, летишь из Москвы в Париж. Сколько лет пилоту?',
    options: ['Столько, сколько тебе', '30', '45', 'Данные засекречены'],
    correct: 0,
  }),
  () => ({
    text: 'Два отца и два сына поймали трёх зайцев, и каждому досталось по одному. Как так вышло?',
    options: ['Их трое: дед, отец и сын', 'Один заяц был лишний', 'Так не бывает', 'Один поймал двоих'],
    correct: 0,
  }),
  () => ({
    text: 'Сколько пальцев на десяти руках?',
    options: ['50', '100', '10', '20'],
    correct: 0,
  }),
  () => ({
    text: 'Что можно увидеть с закрытыми глазами?',
    options: ['Сон', 'Тьму', 'Вспышки света', 'Ничего'],
    correct: 0,
  }),
  () => ({
    text: 'Сколько яиц может съесть человек натощак?',
    options: ['Одно — дальше уже не натощак', 'Сколько угодно', 'Ни одного', 'Ровно два'],
    correct: 0,
  }),
  () => ({
    text: 'Летели три страуса. Охотник одного убил. Сколько страусов осталось?',
    options: ['Страусы не летают', 'Ни одного', 'Два', 'Три'],
    correct: 0,
  }),
  () => ({
    text: 'Чем лучше размешивать чай?',
    options: ['Ложкой', 'Правой рукой', 'Левой рукой', 'Любой рукой'],
    correct: 0,
  }),
  () => ({
    text: 'Что станет больше, если перевернуть вверх ногами?',
    options: ['Число 6', 'Число 8', 'Кирпич', 'Стакан воды'],
    correct: 0,
  }),
  () => ({
    text: 'Как разделить пять яблок между пятью детьми, не разрезая ни одного?',
    options: ['Отдать одно вместе с корзиной', 'Разрезать одно пополам', 'Отдать четыре, одно оставить', 'Так не бывает'],
    correct: 0,
  }),
  () => ({
    text: 'Один термометр показывает +15 градусов. Сколько покажут два таких термометра?',
    options: ['Тоже +15', '+30', 'Зависит от батареи', '0'],
    correct: 0,
  }),
  () => ({
    text: 'Сколько минут нужно варить яйцо, сваренное вкрутую?',
    options: ['Оно уже сварено', '10 минут', '5 минут', 'Сколько угодно'],
    correct: 0,
  }),
  () => ({
    text: 'Когда чёрной кошке легче всего пробраться в дом?',
    options: ['Когда дверь открыта', 'Ночью', 'В грозу', 'Когда никто не видит'],
    correct: 0,
  }),
  () => ({
    text: 'Какого блюда нельзя наесться?',
    options: ['Из пустой тарелки', 'Супа', 'Хлеба', 'Каши'],
    correct: 0,
  }),
  () => ({
    text: 'Что в огне не горит и в воде не тонет?',
    options: ['Лёд', 'Дерево', 'Бумага', 'Пенопласт'],
    correct: 0,
  }),
];

function dailyQuestions() {
  const rnd = mulberry32(freshSeed());
  const raw = [
    ...pickN(rnd, ATTENTION, 3),
    ...pickN(rnd, TRICK, 2),
  ];
  return raw.map((gen) => {
    const q = gen(rnd);
    const unique = dedupOptions(q.options);
    const right = unique[q.correct];
    const shuffled = pickN(rnd, unique, unique.length);
    return { text: q.text, options: shuffled, correct: shuffled.indexOf(right) };
  });
}

module.exports = { dailyQuestions };
