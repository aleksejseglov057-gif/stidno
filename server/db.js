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
    const extraLeft = getUser(userId).extra_rounds;
    return { freeLeft: freeLeft(u), extraLeft: Math.max(0, extraLeft) };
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
  if (valid) {
    // Для стрика используем отдельную метку last_scored: она растёт один раз в день,
    // поэтому несколько раундов за день не сбрасывают серию
    const u = db.prepare('SELECT streak, last_scored FROM users WHERE id = ?').get(userId);
    if (u.last_scored === yesterdayStr()) streak = u.streak + 1;
    else streak = 1;
    db.prepare('UPDATE users SET points = points + ?, streak = ?, last_scored = ? WHERE id = ?')
      .run(score, streak, todayStr(), userId);
  }
  return { score, correctness, valid, streak };
}

function leaderboard(limit) {
  return db.prepare('SELECT name, points, streak FROM users ORDER BY points DESC, id ASC LIMIT ?').all(limit || 10);
}

function getUser(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

module.exports = { db, upsertUser, startRound, spendRound, grantExtra, finishRound, leaderboard, getUser, freeLeft, todayStr, FREE_ROUNDS_PER_DAY };
