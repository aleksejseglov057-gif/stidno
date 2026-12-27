const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

let config = { botUsername: '' };
let round = null; // { id, questions, qIndex, answers, timer, deadline }
let answered = false;

const $ = (id) => document.getElementById(id);
const show = (name) => {
  for (const v of ['home', 'quiz', 'result']) $(v).classList.toggle('hidden', v !== name);
};

async function api(path, body) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData: tg.initData, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Ошибка сети');
  return data;
}

// Карточка уровня создаётся из кода — правки в index.html не нужны
function ensureLevelCard() {
  if (!$('levelcard')) {
    const card = document.createElement('div');
    card.id = 'levelcard';
    card.className = 'levelcard';
    card.innerHTML =
      '<div class="lv-line"><span id="lvicon"></span> <b id="lvname"></b> <span id="lvnum" class="lvnum"></span></div>' +
      '<div class="lvbar"><div id="lvfill"></div></div>' +
      '<p id="lvnext" class="lvnext"></p>';
    const stats = $('stats');
    stats.parentNode.insertBefore(card, stats.nextSibling);
  }
}

function renderMe(me) {
  if (!me) return;
  ensureLevelCard();
  $('lvicon').textContent = me.icon;
  $('lvname').textContent = me.title;
  $('lvnum').textContent = 'Уровень ' + me.level;
  $('lvfill').style.width = Math.round((me.progress || 0) * 100) + '%';
  $('lvnext').textContent = me.nextTitle
    ? 'До уровня ' + (me.level + 1) + ' «' + me.nextTitle + '» осталось ' + me.xpLeft + ' очк.'
    : 'Максимальный уровень — ты легенда этой игры 👑';
}

async function loadHome() {
  show('home');
  $('homeMsg').textContent = '';
  $('homeMsg').style.color = '';
  try {
    const cfg = await fetch('/api/config').then((r) => r.json());
    config = cfg;
  } catch {}
  try {
    const lb = await api('leaderboard');
    $('board').innerHTML = lb.top
      .map((r, i) => '<li>' + (i + 1) + '. ' + escapeHtml(r.name || 'Игрок') + ' — ' + r.points + ' очк. · ' + r.icon + ' ' + r.title + ' (ур. ' + r.level + ')</li>')
      .join('');
    if (!lb.top.length) $('board').innerHTML = '<li>Пока никого. Будь первым!</li>';
    renderMe(lb.me);
  } catch (e) {
    $('board').innerHTML = '<li>' + escapeHtml(e.message) + '</li>';
  }
  $('stats').textContent = tg.initDataUnsafe?.user
    ? 'Привет, ' + (tg.initDataUnsafe.user.first_name || 'игрок') + '!'
    : 'Открой игру через бота в Telegram';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

$('playBtn').onclick = async () => {
  $('playBtn').disabled = true;
  try {
    const data = await api('start');
    if (data.needPayment) {
      $('homeMsg').textContent = 'Бесплатные раунды на сегодня закончились. Купи доп. раунд за ' + data.price + ' ⭐';
      $('buyBtn').classList.remove('hidden');
      return;
    }
    $('buyBtn').classList.add('hidden');
    round = { id: data.roundId, questions: data.questions, qIndex: 0, answers: [], timer: null, deadline: 0 };
    show('quiz');
    renderQuestion();
  } catch (e) {
    $('homeMsg').textContent = e.message;
  } finally {
    $('playBtn').disabled = false;
  }
};

$('buyBtn').onclick = async () => {
  try {
    await api('buy-round');
    $('homeMsg').textContent = 'Счёт отправлен в чат с ботом — оплати, и раунд откроется.';
    $('homeMsg').style.color = '#6cd27b';
  } catch (e) {
    $('homeMsg').textContent = e.message;
  }
};

function rankFor(score) {
  if (score >= 45) return '🏆 Легенда';
  if (score >= 35) return '🧠 Мастер викторин';
  if (score >= 25) return '⭐ Знаток';
  if (score >= 15) return '🎯 Уверенный новичок';
  return '🌱 Новичок';
}

function renderQuestion() {
  const q = round.questions[round.qIndex];
  answered = false; // новый вопрос — новый шанс на ответ
  $('qcount').textContent = 'Вопрос ' + (round.qIndex + 1) + ' из ' + round.questions.length;
  const progress = $('progressfill');
  if (progress) progress.style.width = (round.qIndex / round.questions.length) * 100 + '%';
  $('qtext').textContent = q.text;
  $('options').innerHTML = '';
  const deadline = Date.now() + 15000;
  round.deadline = deadline;

  q.options.forEach((opt, i) => {
    const b = document.createElement('button');
    b.textContent = opt;
    b.onclick = () => answer(i, b);
    $('options').appendChild(b);
  });

  const fill = $('timerfill');
  fill.style.width = '100%';
  clearInterval(round.timer);
  round.timer = setInterval(() => {
    const left = deadline - Date.now();
    if (left <= 0) {
      clearInterval(round.timer);
      fill.style.width = '0%';
      answer(-1, null); // время вышло — неверный ответ
      return;
    }
    fill.style.width = (left / 15000) * 100 + '%';
    const secs = Math.ceil(left / 1000);
    $('qcount').textContent = 'Вопрос ' + (round.qIndex + 1) + ' из ' + round.questions.length + ' · осталось ' + secs + ' с';
  }, 100);
}

function answer(i, btn) {
  if (answered) return; // вопрос уже отвечен — поздний клик игнорируем
  answered = true;
  if (btn) btn.classList.add('picked');
  clearInterval(round.timer);
  round.answers.push(i);
  round.qIndex++;
  setTimeout(() => {
    if (round.qIndex < round.questions.length) renderQuestion();
    else finishRound();
  }, 350);
}

async function finishRound() {
  show('result');
  $('answers').innerHTML = '';
  try {
    const res = await api('finish', { roundId: round.id, answers: round.answers });
    if (res.valid) {
      const rank = $('rankline');
      if (rank) rank.textContent = rankFor(res.score);
      $('scoreline').textContent = 'Твой результат: ' + res.score + ' из 50';
      const leftInfo = typeof res.freeLeft === 'number' ? ' · Осталось раундов сегодня: ' + res.freeLeft : '';
      $('streakline').textContent = 'Всего очков: ' + res.totalPoints + ' · Стрик: ' + res.streak + ' 🔥' + leftInfo;
      if (res.levelUp) {
        const p = document.createElement('p');
        p.className = 'levelup';
        p.textContent = res.levelUp.icon + ' Новый уровень ' + res.levelUp.level + ': ' + res.levelUp.title + '! ' + res.levelUp.reward + ' 🎁';
        $('streakline').parentNode.insertBefore(p, $('streakline').nextSibling);
      }
    } else {
      const rank = $('rankline');
      if (rank) rank.textContent = '🤖 Хм-м';
      $('scoreline').textContent = 'Раунд не засчитан (слишком быстро)';
      $('streakline').textContent = 'Сервер заметил слишком быстрое прохождение — попробуй честно 🙂';
    }
    res.correctness.forEach((ok, i) => {
      const p = document.createElement('p');
      p.className = ok ? 'ok' : 'bad';
      p.textContent = (ok ? '✓ ' : '✗ ') + round.questions[i].text;
      $('answers').appendChild(p);
    });
    lastScore = res.valid ? res.score : null;
  } catch (e) {
    $('scoreline').textContent = e.message;
  }
}

let lastScore = null;
$('shareBtn').onclick = () => {
  if (lastScore === null) return;
  const url = 'https://t.me/' + (config.botUsername || '');
  const text = encodeURIComponent('Я набрал ' + lastScore + ' из 50 в «Стидно»! Сможешь лучше? 🧠');
  tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + text);
};

$('homeBtn').onclick = loadHome;
loadHome();
