require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Bot } = require('grammy');
const { upsertUser, startRound, spendRound, grantExtra, finishRound, leaderboard, getUser, freeLeft, levelInfo, FREE_ROUNDS_PER_DAY } = require('./db');
const { dailyQuestions, levelInfo } = require('./questions');

const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const BOT_USERNAME = process.env.BOT_USERNAME || '';
const APP_URL = process.env.APP_URL || '';
const EXTRA_ROUND_PRICE = 25; // звёзды

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---- Проверка подписи Telegram initData (HMAC-SHA256) ----
function verifyInitData(initData) {
  if (!initData || !BOT_TOKEN) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    params.delete('hash');
    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => k + '=' + v)
      .join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const calc = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
    if (calc !== hash) return null;
    return JSON.parse(params.get('user') || 'null');
  } catch {
    return null;
  }
}

// ---- API ----
app.post('/api/start', (req, res) => {
  const user = verifyInitData(req.body.initData);
  if (!user) return res.status(401).json({ error: 'Открой игру через бота в Telegram' });
  const u = upsertUser(user.id, [user.first_name, user.last_name].filter(Boolean).join(' '));

  const canFree = freeLeft(u) > 0;
  if (!canFree && u.extra_rounds <= 0) {
    return res.json({ needPayment: true, price: EXTRA_ROUND_PRICE, streak: u.streak, freeLeft: 0 });
  }
  const { freeLeft: freeLeftNow } = spendRound(u.id, !canFree);
  const questions = dailyQuestions();
  const roundId = startRound(u.id, questions);
  res.json({
    roundId,
    questions: questions.map((q) => ({ text: q.text, options: q.options })),
    freeLeft: freeLeftNow,
  });
});

app.post('/api/finish', (req, res) => {
  const user = verifyInitData(req.body.initData);
  if (!user) return res.status(401).json({ error: 'Открой игру через бота в Telegram' });
  upsertUser(user.id, user.first_name || '');
  const result = finishRound(user.id, Number(req.body.roundId), (req.body.answers || []).map(Number));
  if (!result) return res.status(400).json({ error: 'Раунд уже завершён или не найден' });
  const u = getUser(user.id);
  res.json({
    ...result,
    totalPoints: u.points,
    streak: u.streak,
    freeLeft: freeLeft(u),
    extraLeft: Math.max(0, u.extra_rounds),
    level: levelInfo(u.points),
  });
});

app.post('/api/leaderboard', (req, res) => {
  const user = verifyInitData(req.body.initData);
  if (!user) return res.status(401).json({ error: 'Открой игру через бота в Telegram' });
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const rows = leaderboard(1000);
  const top = rows.slice(0, 10).map((r) => ({ ...r, ...levelInfo(r.points) }));
  const place = rows.findIndex((row) => row.name === name);
  const me = getUser(user.id);
  res.json({
    top,
    myPlace: place >= 0 ? place + 1 : null,
    me: me ? { points: me.points, streak: me.streak, ...levelInfo(me.points) } : null,
  });
});

app.post('/api/buy-round', async (req, res) => {
  const user = verifyInitData(req.body.initData);
  if (!user) return res.status(401).json({ error: 'Открой игру через бота в Telegram' });
  if (!bot) return res.status(500).json({ error: 'Бот не настроен: пропиши BOT_TOKEN в .env' });
  try {
    await bot.api.sendInvoice(user.id, {
      title: 'Дополнительный раунд',
      description: 'Ещё один раунд прямо сейчас',
      payload: 'extra_round:' + user.id,
      currency: 'XTR',
      prices: [{ label: 'Дополнительный раунд', amount: EXTRA_ROUND_PRICE }],
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: 'Не удалось отправить счёт. Открой бота, нажми Start и попробуй ещё раз.' });
  }
});

app.get('/api/config', (req, res) => res.json({ botUsername: BOT_USERNAME }));

// ---- Бот ----
let bot = null;
if (BOT_TOKEN) {
  bot = new Bot(BOT_TOKEN);
  bot.command('start', (ctx) =>
    ctx.reply('Привет! Это «Стидно» — 5 вопросов с подвохом за 3 минуты. Сможешь лучше друзей?', {
      reply_markup: { keyboard: [[{ text: 'Играть 🎮', web_app: { url: APP_URL } }]], resize_keyboard: true },
    })
  );
  bot.on('pre_checkout_query', (ctx) => ctx.answerPreCheckoutQuery(true));
  bot.on('message:successful_payment', async (ctx) => {
    grantExtra(ctx.from.id, 1);
    await ctx.reply('Плюс один раунд 🎉 Жми «Играть» в мини-аппе!');
  });
  bot.catch((err) => console.error('Bot error:', err));
  bot.start().catch((e) => console.error('Не удалось запустить бота:', e.message));
  console.log('Бот запущен: @' + BOT_USERNAME);
} else {
  console.log('Внимание: BOT_TOKEN не задан — бот отключён, работает только веб-сервер.');
}

app.listen(PORT, () => console.log('Server running on port ' + PORT));
