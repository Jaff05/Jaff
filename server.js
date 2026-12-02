require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, JWT_SECRET, PORT = 3000 } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !JWT_SECRET) {
  console.error('Saknar SUPABASE_URL, SUPABASE_SERVICE_KEY eller JWT_SECRET (se .env.example / Render → Environment).');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

// Jämför två strängar i konstant tid (hashar först så längderna blir lika)
const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};
// Gör så att % och _ i användarnamnet tas bokstavligt i ilike
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render ligger bakom en proxy – krävs för rate limit + https
app.use('/api/login', express.json({ limit: '2kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  next();
});

const readSession = (req) => {
  try { const t = jwt.verify(req.cookies.session, JWT_SECRET); return t && t.uid ? t : null; } catch { return null; }
};
const isAuthed = (req) => !!readSession(req);
const requireAuth = (req, res, next) =>
  isAuthed(req) ? next() : req.path.startsWith('/api') ? res.sendStatus(401) : res.redirect('/');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

app.post('/api/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password || password.length > 200) {
    return res.status(400).json({ error: 'Fyll i användarnamn och lösenord.' });
  }

  // Användarnamnet matchas utan hänsyn till stora/små bokstäver
  const { data, error } = await db
    .from('app_users')
    .select('id, password')
    .ilike('username', escapeLike(username.trim()))
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Supabase-fel:', error.message);
    return res.status(500).json({ error: 'Något gick fel. Försök igen.' });
  }

  const ok = data ? safeEqual(password, data.password) : safeEqual(password, crypto.randomBytes(16).toString('hex'));
  if (!data || !ok) return res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });

  const token = jwt.sign({ ok: true, uid: data.id }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('session', token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600 * 1000,
  });
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => { res.clearCookie('session'); res.json({ ok: true }); });


// ---------- Projekt ----------
const toClient = (r) => ({ id: r.id, title: r.title, desc: r.description, x: r.x, y: r.y, goals: r.goals });
const COLS = 'id, title, description, x, y, goals';

// Validerar och rensar indata. Returnerar { fields } eller { error }.
function parseProject(b, full) {
  if (!b || typeof b !== 'object') return { error: 'Ogiltig data.' };
  const f = {};
  if ('title' in b || full) {
    if (typeof b.title !== 'string') return { error: 'Ogiltig titel.' };
    f.title = b.title.trim().slice(0, 120);
  }
  if ('desc' in b || full) {
    if (typeof b.desc !== 'string') return { error: 'Ogiltig beskrivning.' };
    f.description = b.desc.trim().slice(0, 2000);
  }
  if ('goals' in b || full) {
    if (!Array.isArray(b.goals) || b.goals.length > 50) return { error: 'Ogiltiga mål.' };
    f.goals = [];
    for (const g of b.goals) {
      if (!g || typeof g.text !== 'string') return { error: 'Ogiltiga mål.' };
      const text = g.text.trim().slice(0, 200);
      if (!text) continue;
      f.goals.push({ id: String(g.id || crypto.randomBytes(4).toString('hex')).slice(0, 20), text, done: g.done === true });
    }
  }
  for (const k of ['x', 'y']) {
    if (k in b || full) {
      const n = Number(b[k]);
      if (!Number.isFinite(n)) return { error: 'Ogiltig position.' };
      f[k] = Math.max(-1e6, Math.min(1e6, n));
    }
  }
  return { fields: f };
}

const requireUser = (req, res, next) => {
  const s = readSession(req);
  if (!s) return res.sendStatus(401);
  req.uid = s.uid;
  next();
};
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error('Projekt-fel:', e.message || e);
  res.status(500).json({ error: 'Något gick fel. Försök igen.' });
});

const projects = express.Router();
projects.use(requireUser, express.json({ limit: '100kb' }));

projects.get('/', wrap(async (req, res) => {
  const { data, error } = await db.from('projects').select(COLS).eq('user_id', req.uid).order('id');
  if (error) throw error;
  res.json(data.map(toClient));
}));

projects.post('/', wrap(async (req, res) => {
  const { fields, error: bad } = parseProject(req.body, true);
  if (bad) return res.status(400).json({ error: bad });
  const { data, error } = await db.from('projects').insert({ ...fields, user_id: req.uid }).select(COLS).single();
  if (error) throw error;
  res.status(201).json(toClient(data));
}));

projects.put('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.sendStatus(400);
  const { fields, error: bad } = parseProject(req.body, false);
  if (bad) return res.status(400).json({ error: bad });
  const { data, error } = await db.from('projects')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', req.uid).select(COLS).maybeSingle();
  if (error) throw error;
  if (!data) return res.sendStatus(404);
  res.json(toClient(data));
}));

projects.delete('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.sendStatus(400);
  const { error } = await db.from('projects').delete().eq('id', id).eq('user_id', req.uid);
  if (error) throw error;
  res.json({ ok: true });
}));

app.use('/api/projects', projects);
app.get('/projekt', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'private', 'projekt.html')));


// ---------- Kalender ----------
const EV_COLS = 'id, title, event_date, all_day, start_time, end_time, category, recur, note';
const EV_CATS = ['jobb', 'privat', 'skola', 'tran', 'ovr'];
const EV_RECUR = ['', 'w', 'm', 'y'];
const evToClient = (r) => ({
  id: r.id, title: r.title, date: r.event_date, allDay: r.all_day, start: r.start_time, end: r.end_time,
  cat: r.category, repeat: r.recur, note: r.note,
});

// Validerar en hel händelse. Returnerar { fields } eller { error }.
function parseEvent(b) {
  if (!b || typeof b !== 'object') return { error: 'Ogiltig data.' };
  const title = typeof b.title === 'string' ? b.title.trim().slice(0, 120) : '';
  if (!title) return { error: 'Skriv en titel.' };
  const date = typeof b.date === 'string' ? b.date : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return { error: 'Ogiltigt datum.' };
  const allDay = b.allDay === true;
  const time = (v) => (v === '' || v == null ? '' : typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
  const start = allDay ? '' : time(b.start), end = allDay ? '' : time(b.end);
  if (start === null || end === null) return { error: 'Ogiltig tid.' };
  if (start && end && end < start) return { error: 'Sluttiden ligger före starttiden.' };
  const category = EV_CATS.includes(b.cat) ? b.cat : 'ovr';
  const recur = EV_RECUR.includes(b.repeat) ? b.repeat : '';
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 500) : '';
  return { fields: { title, event_date: date, all_day: allDay, start_time: start, end_time: end, category, recur, note } };
}

const events = express.Router();
events.use(requireUser, express.json({ limit: '20kb' }));

events.get('/', wrap(async (req, res) => {
  const { data, error } = await db.from('events').select(EV_COLS).eq('user_id', req.uid).order('event_date').order('id');
  if (error) throw error;
  res.json(data.map(evToClient));
}));

events.post('/', wrap(async (req, res) => {
  const { fields, error: bad } = parseEvent(req.body);
  if (bad) return res.status(400).json({ error: bad });
  const { data, error } = await db.from('events').insert({ ...fields, user_id: req.uid }).select(EV_COLS).single();
  if (error) throw error;
  res.status(201).json(evToClient(data));
}));

events.put('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.sendStatus(400);
  const { fields, error: bad } = parseEvent(req.body);
  if (bad) return res.status(400).json({ error: bad });
  const { data, error } = await db.from('events')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', req.uid).select(EV_COLS).maybeSingle();
  if (error) throw error;
  if (!data) return res.sendStatus(404);
  res.json(evToClient(data));
}));

events.delete('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.sendStatus(400);
  const { error } = await db.from('events').delete().eq('id', id).eq('user_id', req.uid);
  if (error) throw error;
  res.json({ ok: true });
}));

app.use('/api/events', events);
app.get('/kalender', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'private', 'kalender.html')));

app.get('/hem', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'private', 'hem.html')));
app.get('/', (req, res, next) => (isAuthed(req) ? res.redirect('/hem') : next()));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, '0.0.0.0', () => console.log(`Körs på http://localhost:${PORT}`));
