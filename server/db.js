// База данных на встроенном в Node.js SQLite (node:sqlite).
// Никаких внешних пакетов и нативной сборки — файл stidno.db лежит рядом с проектом.
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, '..', 'stidno.db'));

const FREE_ROUNDS_PER_DAY = 5; // бесплатных раундов в день

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 0,
  extra_rounds INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_played TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  questions TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  valid INTEGER NOT NULL DEFAULT 1,
  started_at INTEGER NOT NULL,
  finished INTEGER NOT NULL DEFAULT 0
);
`);

// Мягкая миграция для уже существующей базы: если колонок нет — добавим.
for (const stmt of [
  "ALTER TABLE users ADD COLUMN free_used INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN free_date TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN last_scored TEXT NOT NULL DEFAULT ''",
]) {
  try { db.exec(stmt); } catch {} // колонка уже есть — ок
}

const todayStr = () => new Date().toISOString().slice(0, 10);
const yesterdayStr = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

// ---- Уровни ----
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

function upsertUser(id, name) {
  db.prepare('INSERT INTO users (id, name) VALUES (?, ?) ON CONFLICT(id) DO NOTHING').run(id, name || '');
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function startRound(userId, questions) {
  const info = db
    .prepare('INSERT INTO rounds (user_id, questions, started_at) VALUES (?, ?, ?)')
    .run(userId, JSON.stringify(questions), Date.now());
  return Number(info.lastInsertRowid);
}

// Сколько бесплатных раундов осталось у игрока на сегодня
function freeLeft(user) {
  if (!user) return FREE_ROUNDS_PER_DAY;
  const used = user.free_date === todayStr() ? user.free_used : 0;
  return Math.max(0, FREE_ROUNDS_PER_DAY - used);
}

// useExtra: тратим купленный раунд, иначе списываем один бесплатный за сегодня
function spendRound(userId, useExtra) {
  const today = todayStr();
  const u = getUser(userId);
  if (useExtra) {
    db.prepare('UPDATE users SET extra_rounds = extra_rounds - 1 WHERE id = ? AND extra_rounds > 0').run(userId);
    return { freeLeft: freeLeft(u), extraLeft: Math.max(0, getUser(userId).extra_rounds) };
  }
  const used = u.free_date === today ? u.free_used : 0;
  db.prepare('UPDATE users SET free_used = ?, free_date = ?, last_played = ? WHERE id = ?')
    .run(used + 1, today, today, userId);
  return { freeLeft: Math.max(0, FREE_ROUNDS_PER_DAY - used - 1), extraLeft: Math.max(0, u.extra_rounds) };
}

function grantExtra(userId, n) {
  db.prepare('UPDATE users SET extra_rounds = extra_rounds + ? WHERE id = ?').run(n, userId);
}

function finishRound(userId, roundId, answers) {
  const r = db.prepare('SELECT * FROM rounds WHERE id = ? AND user_id = ?').get(roundId, userId);
  if (!r || r.finished) return null;

  const before = levelInfo(db.prepare('SELECT points FROM users WHERE id = ?').get(userId).points).level;

  const elapsed = Date.now() - r.started_at;
  const questions = JSON.parse(r.questions);
  const minTotal = questions.length * 300;      // быстрее — значит бот
  const maxTotal = questions.length * 15000 + 5000; // дольше — значит подглядывал и вернулся

  let valid = Number.isInteger(elapsed) && elapsed >= minTotal && elapsed <= maxTotal;
  const correctness = [];
  let score = 0;
  for (let i = 0; i < questions.length; i++) {
    const ok = valid && answers[i] === questions[i].correct;
    correctness.push(!!ok);
    if (ok) score += 10;
  }

  db.prepare('UPDATE rounds SET finished = 1, score = ?, valid = ? WHERE id = ?').run(score, valid ? 1 : 0, roundId);

  let streak = 0;
  let levelUp = null;
  if (valid) {
    // Для стрика отдельная метка last_scored: растёт один раз в день,
    // поэтому несколько раундов за день не сбрасывают серию
    const u = db.prepare('SELECT streak, last_scored FROM users WHERE id = ?').get(userId);
    if (u.last_scored === yesterdayStr()) streak = u.streak + 1;
    else streak = 1;
    db.prepare('UPDATE users SET points = points + ?, streak = ?, last_scored = ? WHERE id = ?')
      .run(score, streak, todayStr(), userId);

    const after = levelInfo(getUser(userId).points);
    if (after.level > before) {
      grantExtra(userId, 1); // награда за новый уровень
      levelUp = { level: after.level, icon: after.icon, title: after.title, reward: '+1 раунд' };
    }
  }
  return { score, correctness, valid, streak, levelUp };
}

function leaderboard(limit) {
  return db.prepare('SELECT name, points, streak FROM users ORDER BY points DESC, id ASC LIMIT ?').all(limit || 10);
}

function getUser(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

module.exports = { db, upsertUser, startRound, spendRound, grantExtra, finishRound, leaderboard, getUser, freeLeft, levelInfo, todayStr, FREE_ROUNDS_PER_DAY };
module.exports = { db, upsertUser, startRound, spendRound, grantExtra, finishRound, leaderboard, getUser, freeLeft, todayStr, FREE_ROUNDS_PER_DAY };
