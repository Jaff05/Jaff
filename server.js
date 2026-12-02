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
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password || password.length > 200) {
    return res.status(400).json({ error: 'Fyll i användarnamn och lösenord.' });
  }

  // Användarnamnet matchas utan hänsyn till stora/små bokstäver
  const { data, error } = await db
    .from('app_users')
    .select('password')
    .ilike('username', escapeLike(username.trim()))
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Supabase-fel:', error.message);
    return res.status(500).json({ error: 'Något gick fel. Försök igen.' });
  }

  const ok = data ? safeEqual(password, data.password) : safeEqual(password, crypto.randomBytes(16).toString('hex'));
  if (!data || !ok) return res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });

  const token = jwt.sign({ ok: true }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('session', token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600 * 1000,
  });
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => { res.clearCookie('session'); res.json({ ok: true }); });

app.get('/hem', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'private', 'hem.html')));
app.get('/', (req, res, next) => (isAuthed(req) ? res.redirect('/hem') : next()));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, '0.0.0.0', () => console.log(`Körs på http://localhost:${PORT}`));
