// Генератор вопросов. Набор случайный для КАЖДОГО раунда,
// сложность зависит от уровня игрока (уровень растёт от набранных очков).
const crypto = require('crypto');

// ---- Уровни (xp = сколько всего очков нужно) ----
const LEVELS = [
  { level: 1, icon: '🌱', title: 'Новичок',      xp: 0 },
  { level: 2, icon: '📚', title: 'Ученик',       xp: 100 },
  { level: 3, icon: '⭐', title: 'Знаток',       xp: 250 },
  { level: 4, icon: '🤓', title: 'Ботаник',      xp: 450 },
  { level: 5, icon: '🎯', title: 'Мастер',       xp: 700 },
  { level: 6, icon: '🧠', title: 'Эксперт',      xp: 1000 },
  { level: 7, icon: '🏆', title: 'Гроссмейстер', xp: 1400 },
  { level: 8, icon: '👑', title: 'Легенда',      xp: 1900 },
  { level: 9, icon: '🚀', title: 'Мифический',   xp: 2500 },
];

function levelInfo(points) {
  let cur = LEVELS[0];
  let next = null;
  for (const l of LEVELS) {
    if (points >= l.xp) cur = l;
    else { next = l; break; }
  }
  const span = next ? next.xp - cur.xp : 0;
  return {
    level: cur.level,
    icon: cur.icon,
    title: cur.title,
    nextTitle: next ? next.title : null,
    xpLeft: next ? next.xp - points : 0,
    progress: next ? Math.max(0, Math.min(1, (points - cur.xp) / span)) : 1,
  };
}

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

// Если два числовых варианта совпали — сдвигаем второй, чтобы верный остался верным
function dedupOptions(options) {
  const seen = new Set();
  return options.map((v) => {
    if (typeof v === 'number') {
      let x = v;
      while (seen.has(x)) x += 1;
      seen.add(x);
      return x;
    }
    let s = String(v);
    let i = 2;
    while (seen.has(s)) { s = v + ' ' + i; i += 1; }
    seen.add(s);
    return s;
  });
}

function hourWord(h) {
  if (h % 10 === 1 && h % 100 !== 11) return 'час';
  if ([2, 3, 4].includes(h % 10) && ![12, 13, 14].includes(h % 100)) return 'часа';
  return 'часов';
}

// ---- Математика: d — уровень игрока (1..9), числа и хитрость растут с ним ----
const ATTENTION = [
  (r, d) => {
    const a = 2 + Math.floor(r() * (4 + d));
    const tail = d >= 4 ? 1 + Math.floor(r() * (1 + d)) : 0;
    const text = tail
      ? 'Сколько будет ' + a + ' + ' + a + ' × ' + a + ' − ' + tail + '?'
      : 'Сколько будет ' + a + ' + ' + a + ' × ' + a + '?';
    const correct = a + a * a - tail;
    return {
      text,
      options: [correct, (a + a) * a - tail, a * a - tail, a * 3 - tail],
      correct,
    };
  },
  (r, d) => {
    const a = 4 + Math.floor(r() * (4 + 2 * d));
    const b = 1 + Math.floor(r() * Math.min(a, 2 + d));
    const e = d >= 3 ? 1 + Math.floor(r() * Math.max(1, Math.min(1 + d, a - b - 1))) : 0;
    const c = 1 + Math.floor(r() * (2 + d));
    const correct = a - b - e + c;
    const mid = e ? ' ещё ' + e + ' улетело' : '';
    return {
      text: 'На дереве сидело ' + a + ' птиц, ' + b + ' улетело' + mid + ', потом ' + c + ' прилетело. Сколько стало?',
      options: [correct, a + b + c - e, a - b - e, a + c - e],
      correct,
    };
  },
  (r, d) => {
    const n = 4 + Math.floor(r() * (4 + 2 * d));
    const k = 1 + Math.floor(r() * Math.min(5, n - 1));
    return {
      text: 'Горело ' + n + ' свечей, ' + k + ' из них задули. Сколько свечей останется в итоге?',
      options: [k, n - k, n, n + k],
      correct: k,
    };
  },
  (r, d) => {
    const h = 1 + Math.floor(r() * Math.min(24, 2 + 3 * d));
    return {
      text: 'Сколько секунд в ' + h + ' ' + hourWord(h) + '?',
      options: [3600 * h, 60 * h, 36000 * h, 600 * h],
      correct: 3600 * h,
    };
  },
  (r, d) => {
    if (d >= 5) {
      const a = 3 + Math.floor(r() * (3 + 2 * d));
      const b = 2 + Math.floor(r() * (1 + d));
      const correct = a; // a·b − a·(b−1) = a
      return {
        text: 'Сколько будет ' + a + ' × ' + b + ' − ' + a + ' × ' + (b - 1) + '?',
        options: [a, a * b, a * (b - 1), a + b],
        correct,
      };
    }
    const a = 3 + Math.floor(r() * 6);
    return {
      text: 'Сколько будет ' + a + ' × 1 + 0 × ' + (a + 1) + '?',
      options: [a, a + a + 1, a + 1, 0],
      correct: a,
    };
  },
];

// ---- Ловушки по ярусам сложности ----
const TRICK_EASY = [
  () => ({
    text: 'Что тяжелее: килограмм пуха или килограмм железа?',
    options: ['Одинаково', 'Железо', 'Пух', 'Зависит от погоды'],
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
    text: 'Один термометр показывает +15 градусов. Сколько покажут два таких термометра?',
    options: ['Тоже +15', '+30', 'Зависит от батареи', '0'],
    correct: 0,
  }),
  () => ({
    text: 'Чем лучше размешивать чай?',
    options: ['Ложкой', 'Правой рукой', 'Левой рукой', 'Любой рукой'],
    correct: 0,
  }),
  () => ({
    text: 'Когда чёрной кошке легче всего пробраться в дом?',
    options: ['Когда дверь открыта', 'Ночью', 'В грозу', 'Когда никто не видит'],
    correct: 0,
  }),
];

const TRICK_MEDIUM = [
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
    text: 'Сколько пальцев на десяти руках?',
    options: ['50', '100', '10', '20'],
    correct: 0,
  }),
  () => ({
    text: 'Два отца и два сына поймали трёх зайцев, и каждому досталось по одному. Как так вышло?',
    options: ['Их трое: дед, отец и сын', 'Один заяц был лишний', 'Так не бывает', 'Один поймал двоих'],
    correct: 0,
  }),
  () => ({
    text: 'Что можно увидеть с закрытыми глазами?',
    options: ['Сон', 'Тьму', 'Вспышки света', 'Ничего'],
    correct: 0,
  }),
  () => ({
    text: 'Как разделить пять яблок между пятью детьми, не разрезая ни одного?',
    options: ['Отдать одно вместе с корзиной', 'Разрезать одно пополам', 'Отдать четыре, одно оставить', 'Так не бывает'],
    correct: 0,
  }),
  () => ({
    text: 'Что станет больше, если перевернуть вверх ногами?',
    options: ['Число 6', 'Число 8', 'Кирпич', 'Стакан воды'],
    correct: 0,
  }),
];

const TRICK_HARD = [
  () => ({
    text: 'Сколько раз в сутки стрелки часов совпадают?',
    options: ['22', '24', '12', '23'],
    correct: 0,
  }),
  () => ({
    text: 'Что в огне не горит и в воде не тонет?',
    options: ['Лёд', 'Дерево', 'Бумага', 'Пенопласт'],
    correct: 0,
  }),
  () => ({
    text: 'Какого блюда нельзя наесться?',
    options: ['Из пустой тарелки', 'Супа', 'Хлеба', 'Каши'],
    correct: 0,
  }),
  () => ({
    text: 'Одно яйцо варится 4 минуты. Сколько минут варить пять таких яиц?',
    options: ['4 минуты', '20 минут', '5 минут', '16 минут'],
    correct: 0,
  }),
  () => ({
    text: 'Электропоезд едет на юг со скоростью 60 км/ч, ветер дует на север. В какую сторону летит дым?',
    options: ['Никуда — дыма нет', 'На север', 'На юг', 'Против ветра'],
    correct: 0,
  }),
  () => ({
    text: 'На берёзе росло 8 больших яблок и 3 маленьких. Сколько всего яблок росло на берёзе?',
    options: ['Ни одного — на берёзе яблоки не растут', '11', '8', '3'],
    correct: 0,
  }),
];

// Состав раунда по уровню: [простые, средние, сложные]
function mixFor(level) {
  if (level <= 2) return [4, 1, 0];
  if (level <= 5) return [3, 2, 0];
  if (level <= 7) return [2, 2, 1];
  return [1, 2, 2];
}

// name сохранён для совместимости: index.js вызывает dailyQuestions(level)
function dailyQuestions(level) {
  const d = Math.max(1, Math.min(9, Number(level) || 1));
  const [easy, med, hard] = mixFor(d);
  const rnd = mulberry32(freshSeed());
  const raw = [
    ...pickN(rnd, TRICK_EASY, easy).map((f) => () => f()),
    ...pickN(rnd, TRICK_MEDIUM, med).map((f) => () => f()),
    ...pickN(rnd, TRICK_HARD, hard).map((f) => () => f()),
    ...pickN(rnd, ATTENTION, 3).map((g) => (rr) => g(rr, d)),
  ];
  return raw.map((gen) => {
    const q = gen(rnd);
    // dedupOptions не меняет порядок, поэтому индекс верного ответа остаётся тем же,
    // а значение может «сдвинуться», если был дубль — берём значение по индексу
    const right = dedupOptions(q.options)[q.correct];
    const unique = dedupOptions(q.options);
    const shuffled = pickN(rnd, unique, unique.length);
    return { text: q.text, options: shuffled, correct: shuffled.indexOf(right) };
  });
}

module.exports = { dailyQuestions, levelInfo, LEVELS };
