// Генератор вопросов-ловушек. Набор один на весь день (seed = дата),
// поэтому все игроки в этот день отвечают на одинаковые вопросы —
// честный лидерборд, а читерить по подсказке друга бессмысленно.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashDate(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h >>> 0;
}

function pickN(rnd, arr, n) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  }
  return out;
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
      correct: a + a * a,
    };
  },
  (r) => {
    const a = 5 + Math.floor(r() * 5);
    const b = 1 + Math.floor(r() * 3);
    const c = 1 + Math.floor(r() * 3);
    return {
      text: 'На дереве сидело ' + a + ' птиц, ' + b + ' улетело, потом ' + c + ' прилетело. Сколько стало?',
      options: [a - b + c, a + b + c, a - b, a + c],
      correct: a - b + c,
    };
  },
  (r) => {
    const n = 4 + Math.floor(r() * 4);
    const k = 1 + Math.floor(r() * Math.min(3, n));
    return {
      text: 'Горело ' + n + ' свечей, ' + k + ' из них задули. Сколько свечей останется в итоге?',
      options: [k, n - k, n, n + k],
      correct: k,
    };
  },
  (r) => {
    const h = 1 + Math.floor(r() * 3);
    return {
      text: 'Сколько секунд в ' + h + ' ' + hourWord(h) + '?',
      options: [3600 * h, 60 * h, 36000 * h, 600 * h],
      correct: 3600 * h,
    };
  },
  (r) => {
    const a = 3 + Math.floor(r() * 6);
    return {
      text: 'Сколько будет ' + a + ' × 1 + 0 × ' + (a + 1) + '?',
      options: [a, a + a + 1, a + 1, 0],
      correct: a,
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
];

function dailyQuestions(dateStr) {
  const day = dateStr || new Date().toISOString().slice(0, 10);
  const rnd = mulberry32(hashDate(day));
  // Порядок правильного ответа тоже перемешиваем, чтобы «правильный» не всегда был первым
  const raw = [
    ...pickN(rnd, ATTENTION, 3),
    ...pickN(rnd, TRICK, 2),
  ];
  return raw.map((gen) => {
    const q = gen(rnd);
    const right = q.options[q.correct];
    const shuffled = pickN(rnd, q.options, q.options.length);
    return { text: q.text, options: shuffled, correct: shuffled.indexOf(right) };
  });
}

module.exports = { dailyQuestions };
