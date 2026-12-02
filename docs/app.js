// Delad kod för alla sidor: Supabase-klient, inloggning och ett api() som ersätter den gamla servern.
// Laddas i <head> efter supabase-js och config.js.
(function () {
  const C = window.JAFF_CONFIG || {};
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  window.jaffSb = sb;

  const root = document.documentElement;
  const page = root.dataset.page; // "login" eller sidans namn
  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());
  const toLogin = () => location.replace('index.html');

  // ---------- Inloggning ----------
  const toEmail = (u) => {
    u = String(u).trim().toLowerCase();
    return u.includes('@') ? u : u + '@' + (C.USERNAME_DOMAIN || 'jaff.local');
  };

  window.jaffLogin = async (username, password) => {
    const { error } = await sb.auth.signInWithPassword({ email: toEmail(username), password });
    if (!error) return;
    if (error.status === 429) throw new Error('För många försök. Vänta en stund och försök igen.');
    if (error.status === 400) throw new Error('Fel användarnamn eller lösenord.');
    throw new Error('Kunde inte logga in. Försök igen.');
  };

  window.jaffLogout = async () => {
    await sb.auth.signOut().catch(() => {});
    toLogin();
  };

  const session = sb.auth.getSession().then(({ data }) => data.session).catch(() => null);

  if (page === 'login') {
    // Redan inloggad: gå direkt till översikten
    session.then((s) => { if (s) location.replace('hem.html'); });
  } else {
    // Skyddad sida: visa inget innan vi vet att någon är inloggad
    root.style.visibility = 'hidden';
    session.then((s) => {
      if (!s) return toLogin();
      root.style.visibility = '';
      ready(() => showProfile(s));
    });
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') toLogin(); });
  }

  function showProfile(s) {
    const box = document.querySelector('.profile');
    if (!box) return;
    const name = (s.user.email || '').split('@')[0];
    const strong = box.querySelector('strong');
    if (strong && name) strong.textContent = name;
    const small = box.querySelector('small');
    if (small) {
      const a = document.createElement('a');
      a.href = '#'; a.textContent = 'Logga ut';
      a.style.cssText = 'color:inherit;text-decoration:underline;cursor:pointer';
      a.addEventListener('click', (e) => { e.preventDefault(); window.jaffLogout(); });
      small.textContent = '';
      small.appendChild(a);
    }
  }

  // ---------- Validering (samma regler som server.js hade) ----------
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');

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
        f.goals.push({ id: String(g.id || rid()).slice(0, 20), text, done: g.done === true });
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

  const EV_CATS = ['jobb', 'privat', 'skola', 'tran', 'ovr'];
  const EV_RECUR = ['', 'w', 'm', 'y'];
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

  // ---------- Tabeller ----------
  const TABLES = {
    projects: {
      cols: 'id, title, description, x, y, goals',
      order: ['id'],
      parse: parseProject,
      out: (r) => ({ id: r.id, title: r.title, desc: r.description, x: r.x, y: r.y, goals: r.goals }),
    },
    events: {
      cols: 'id, title, event_date, all_day, start_time, end_time, category, recur, note',
      order: ['event_date', 'id'],
      parse: (b) => parseEvent(b),
      out: (r) => ({
        id: r.id, title: r.title, date: r.event_date, allDay: r.all_day, start: r.start_time, end: r.end_time,
        cat: r.category, repeat: r.recur, note: r.note,
      }),
    },
  };

  function check(res) {
    if (!res.error) return;
    console.error('Supabase-fel:', res.error);
    if (res.status === 401 || res.error.code === 'PGRST301') { toLogin(); throw new Error('Utloggad'); }
    throw new Error('Något gick fel. Försök igen.');
  }

  // Samma anrop som sidorna gjorde mot servern, t.ex. api('PUT', '/api/events/5', {...}).
  // Ägaren (owner) sätts av databasen och RLS ser till att man bara når sina egna rader.
  window.jaffApi = async (method, url, body) => {
    const m = /^\/api\/(projects|events)(?:\/(\d+))?$/.exec(url);
    if (!m) throw new Error('Okänd adress.');
    const T = TABLES[m[1]], table = m[1], id = m[2] ? Number(m[2]) : null;
    if (!(await session)) { toLogin(); throw new Error('Utloggad'); }

    if (method === 'GET') {
      let q = sb.from(table).select(T.cols);
      for (const o of T.order) q = q.order(o);
      const res = await q;
      check(res);
      return res.data.map(T.out);
    }
    if (method === 'DELETE') {
      check(await sb.from(table).delete().eq('id', id));
      return { ok: true };
    }

    const { fields, error: bad } = T.parse(body, method === 'POST');
    if (bad) throw new Error(bad);
    const res = method === 'POST'
      ? await sb.from(table).insert(fields).select(T.cols).single()
      : await sb.from(table).update({ ...fields, updated_at: new Date().toISOString() }).eq('id', id).select(T.cols).maybeSingle();
    check(res);
    if (!res.data) throw new Error('Hittades inte. Ladda om sidan.');
    return T.out(res.data);
  };
})();
