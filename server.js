require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, USERNAME_PEPPER, JWT_SECRET, PORT = 3000 } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !USERNAME_PEPPER || !JWT_SECRET) {
  console.error('Fyll i alla värden i .env (se .env.example).');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const hashUser = (u) =>
  crypto.createHmac('sha256', USERNAME_PEPPER).update(String(u).trim().toLowerCase()).digest('hex');
const DUMMY = bcrypt.hashSync('dummy-lösenord', 12); // jämn svarstid även när användaren saknas

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2kb' }));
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

const isAuthed = (req) => {
  try { jwt.verify(req.cookies.session, JWT_SECRET); return true; } catch { return false; }
};
const requireAuth = (req, res, next) =>
  isAuthed(req) ? next() : req.path.startsWith('/api') ? res.sendStatus(401) : res.redirect('/');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

app.post('/api/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || password.length > 200) {
    return res.status(400).json({ error: 'Fyll i användarnamn och lösenord.' });
  }
  const { data, error } = await db
    .from('app_users').select('password_hash').eq('username_hash', hashUser(username)).maybeSingle();
  if (error) { console.error(error.message); return res.status(500).json({ error: 'Något gick fel. Försök igen.' }); }

  const ok = await bcrypt.compare(password, data ? data.password_hash : DUMMY);
  if (!data || !ok) return res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });

  const token = jwt.sign({ ok: true }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('session', token, {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600 * 1000,
  });
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => { res.clearCookie('session'); res.json({ ok: true }); });

app.get('/hem', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'private', 'hem.html')));
app.get('/', (req, res, next) => (isAuthed(req) ? res.redirect('/hem') : next()));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, '0.0.0.0', () => console.log(`Körs på http://localhost:${PORT}`));
