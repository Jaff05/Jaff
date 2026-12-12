'use strict';
// JamFest – rytmspel för flera spelare. Statisk sida (GitHub Pages), P2P via PeerJS.
const $ = s => document.querySelector(s);
const app = $('#app'), cv = $('#cv'), g2 = cv.getContext('2d'), modal = $('#modal');
const KEYMAP = { d: 0, f: 1, j: 2, k: 3 };
const COLORS = ['#45f882', '#ff4f7b', '#ffd84a', '#4fb3ff'];
const INSTR = { guitar: ['Gitarr', '🎸'], bass: ['Bas', '🎻'], drums: ['Trummor', '🥁'], vocals: ['Sång', '🎤'] };
const DIFFS = { easy: ['Lätt', 0.45], medium: ['Medel', 0.22], hard: ['Svår', 0.1], expert: ['Expert', 0] };
const WIN = 0.11, PERFECT = 0.05;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const toast = (msg, ms = 2500) => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.append(d); setTimeout(() => d.remove(), ms); };

// ---------- Ljud ----------
let ctx, master, noiseBuf;
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
const mtof = m => 440 * 2 ** ((m - 69) / 12);
function tone(type, freq, t, len, vol, o = {}) {
  const os = ctx.createOscillator(); os.type = type; os.frequency.value = freq; if (o.det) os.detune.value = o.det;
  let node = os;
  if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + len); node.connect(f); node = f; }
  if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = o.vib; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + len + .3); }
  const g = ctx.createGain(), a = o.a || .005, rel = o.rel || .05;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
  g.gain.setValueAtTime(vol, t + Math.max(a, len * (o.sus || 0))); g.gain.exponentialRampToValueAtTime(.0001, t + len + rel);
  node.connect(g); g.connect(master); os.start(t); os.stop(t + len + rel + .05);
}
function noise(t, hp, dec, vol) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dec + .05);
}
function playNote(kind, n, t) {
  t = Math.max(t, ctx.currentTime);
  const d = n.d || 0;
  if (kind === 'drums') {
    const k = n.m ?? n.l;
    if (k === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + .15); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(g); g.connect(master); o.start(t); o.stop(t + .35); }
    else if (k === 1) { noise(t, 1200, .18, .5); tone('triangle', 190, t, .06, .3); }
    else if (k === 2) noise(t, 7000, .05, .22);
    else noise(t, 3500, .9, .3);
    return;
  }
  if (n.m == null) return;
  const f = mtof(n.m);
  if (kind === 'guitar') { const L = Math.max(d, .22) + .1; tone('sawtooth', f, t, L, .09, { lp: 3200, lp2: 900, det: -8 }); tone('sawtooth', f, t, L, .09, { lp: 3200, lp2: 900, det: 8 }); }
  else if (kind === 'bass') { const L = Math.max(d, .2) + .08; tone('square', f, t, L, .14, { lp: 800, lp2: 200 }); tone('sine', f, t, L, .25); }
  else if (kind === 'vocals') { const L = Math.max(d, .3); tone('triangle', f, t, L, .13, { lp: 1900, a: .05, sus: .9, rel: .15, vib: f * .012 }); tone('sine', f * 2, t, L, .04, { a: .06, sus: .9, rel: .15 }); }
}
const missSound = () => { if (ctx) { tone('square', 70, ctx.currentTime, .08, .08, { lp: 300 }); } };

// ---------- Inbyggda låtar (genereras procedurellt, ljudet syntas) ----------
const BUILTIN = [
  { id: 'neon', title: 'Neonnatt', artist: 'JamFest Band', bpm: 124, key: 2, minor: true, prog: [0, 5, 3, 4], bars: 44, seed: 11, gp: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] },
  { id: 'midsommar', title: 'Midsommarrock', artist: 'De Glada Grodorna', bpm: 140, key: 7, minor: false, prog: [0, 4, 5, 3], bars: 48, seed: 42, gp: [0, 4, 6, 8, 12, 14] },
  { id: 'kaffe', title: 'Kall Kaffe', artist: 'Lo-Fi Lasse', bpm: 92, key: 5, minor: true, prog: [0, 3, 6, 4], bars: 32, seed: 7, gp: [0, 3, 6, 8, 10, 13] },
  { id: 'tomte', title: 'Turbotomten', artist: 'Nordpolen Punks', bpm: 172, key: 0, minor: false, prog: [0, 3, 4, 4], bars: 56, seed: 99, gp: [0, 2, 4, 6, 8, 10, 12, 14] },
];
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }
function genSong(o) {
  const R = rng(o.seed), beat = 60 / o.bpm, sc = o.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const deg = d => sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const laneOf = (d, root) => ({ 0: 0, 2: 1, 4: 2 }[(((d - root) % 7) + 7) % 7] ?? 3);
  const T = { guitar: [], bass: [], drums: [], vocals: [] };
  const t0 = beat * 4; let mel = 7;
  for (let b = 0; b < o.bars; b++) {
    const bt = t0 + b * beat * 4, root = o.prog[b % o.prog.length], chorus = Math.floor(b / 8) % 2 === 1, full = b >= 2;
    for (let i = 0; i < 8; i++) {
      const t = bt + i * beat / 2;
      if (i === 0 && b % 8 === 0) T.drums.push({ t, l: 3, m: 3 });
      else if (i % 4 === 0 || (full && i % 2 === 1 && R() < .2)) T.drums.push({ t, l: 0, m: 0 });
      else if (i % 4 === 2) T.drums.push({ t, l: 1, m: 1 });
      else if (full) T.drums.push({ t, l: 2, m: 2 });
    }
    if (b >= 1) for (let q = 0; q < 4; q++) {
      const d = root + (q === 2 && R() < .4 ? 4 : 0) + (q === 3 && R() < .3 ? 2 : 0);
      T.bass.push({ t: bt + q * beat, l: laneOf(d, root), d: 0, m: 36 + o.key + deg(d) });
    }
    if (b >= 2) {
      const offs = [0, 2, 4, 7]; let idx = 0;
      for (const p of o.gp) {
        if (!chorus && R() < .3) continue;
        idx = R() < .6 ? (idx + 1) % 4 : Math.floor(R() * 4);
        T.guitar.push({ t: bt + p * beat / 4, l: idx, d: 0, m: 52 + o.key + deg(root + offs[idx]) });
      }
    }
    if (b >= 4 && b % 8 < 7) for (const p of [0, 2]) {
      if (R() < .25) continue;
      const cands = [root, root + 2, root + 4, root + 7, root + 9].filter(x => x >= 3 && x <= 11);
      mel = cands.reduce((a, x) => Math.abs(x - mel) + R() * 2 < Math.abs(a - mel) ? x : a, cands[0]);
      T.vocals.push({ t: bt + p * beat, l: Math.max(0, Math.min(3, Math.floor((mel - 3) / 2))), d: beat * 1.5, m: 60 + o.key + deg(mel) });
    }
  }
  return { title: o.title, artist: o.artist, bpm: o.bpm, tracks: T };
}

// ---------- Egna låtar (IndexedDB) ----------
const DB = {
  p: null,
  open() { return this.p ||= new Promise((res, rej) => { const r = indexedDB.open('jamfest', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('songs', mode), r = fn(t.objectStore('songs')); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); }); },
  all() { return this.tx('readonly', s => s.getAll()); }, put(o) { return this.tx('readwrite', s => s.put(o)); }, del(id) { return this.tx('readwrite', s => s.delete(id)); },
};

let LIB = [];
async function loadLibrary() {
  LIB = BUILTIN.map(s => ({ key: 'b:' + s.id, title: s.title, artist: s.artist, tag: 'Inbyggd', load: async () => genSong(s) }));
  try {
    const idx = await (await fetch('songs/index.json', { cache: 'no-cache' })).json();
    for (const f of idx) LIB.push({ key: 'r:' + f.file, title: f.title, artist: f.artist, tag: 'Repo', load: async () => { const s = await (await fetch('songs/' + f.file)).json(); if (typeof s.audio === 'string') s.audioUrl = 'songs/' + s.audio; delete s.audio; return s; } });
  } catch { /* körs lokalt via file:// eller saknar songs/ */ }
  try { for (const c of await DB.all()) LIB.push({ key: 'c:' + c.id, title: c.title, artist: c.artist, tag: 'Egen', id: c.id, load: async () => c }); } catch { }
}
async function audioBufferOf(song) {
  if (song._buf !== undefined) return song._buf;
  let ab = null;
  if (song.audio instanceof ArrayBuffer) ab = song.audio;
  else if (song.audio?.buffer instanceof ArrayBuffer) ab = song.audio.buffer;
  else if (song.audioUrl) ab = await (await fetch(song.audioUrl)).arrayBuffer();
  song._buf = ab ? await audio().decodeAudioData(ab.slice(0)) : null;
  return song._buf;
}

// ---------- Auto-chart från ljudfil ----------
function autoChart(buf) {
  const sr = buf.sampleRate, c0 = buf.getChannelData(0), c1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const hop = Math.round(sr * 0.01), n = Math.floor(c0.length / hop);
  const low = new Float32Array(n), mid = new Float32Array(n), high = new Float32Array(n), zc = new Float32Array(n);
  const a1 = 1 - Math.exp(-2 * Math.PI * 180 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
  let l1 = 0, l2 = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    let el = 0, em = 0, eh = 0, z = 0;
    for (let j = i * hop, e = j + hop; j < e; j++) {
      const x = c1 ? (c0[j] + c1[j]) * .5 : c0[j];
      l1 += a1 * (x - l1); l2 += a2 * (x - l2);
      const m = l2 - l1, h = x - l2; el += l1 * l1; em += m * m; eh += h * h;
      if ((m > 0) !== (prev > 0)) z++; prev = m;
    }
    low[i] = Math.sqrt(el / hop); mid[i] = Math.sqrt(em / hop); high[i] = Math.sqrt(eh / hop); zc[i] = z;
  }
  const flux = e => { const f = new Float32Array(n); for (let i = 1; i < n; i++) f[i] = Math.max(0, e[i] - e[i - 1]); return f; };
  const onsets = (f, gap, sens) => {
    let gm = 0; for (const v of f) gm += v; gm /= n;
    const out = []; let last = -1e9, sum = 0; const W = 25;
    for (let i = 0; i < Math.min(n, W); i++) sum += f[i];
    for (let i = 1; i < n - 1; i++) {
      if (i + W < n) sum += f[i + W]; if (i - W - 1 >= 0) sum -= f[i - W - 1];
      const thr = sum / (2 * W + 1) * sens + gm * .3;
      if (f[i] > thr && f[i] >= f[i - 1] && f[i] >= f[i + 1] && i - last >= gap) { out.push(i); last = i; }
    }
    return out;
  };
  const tOf = i => i * hop / sr;
  const buckets = (idxs, val) => { const v = idxs.map(val).sort((a, b) => a - b), q = k => v[Math.floor(v.length * k)] ?? 0, q1 = q(.25), q2 = q(.5), q3 = q(.75); return i => { const x = val(i); return x < q1 ? 0 : x < q2 ? 1 : x < q3 ? 2 : 3; }; };
  const T = {};
  const fl = flux(low), fh = flux(high), fm = flux(mid), mean = f => f.reduce((a, b) => a + b, 0) / n || 1;
  const ml = mean(fl), mh = mean(fh), comb = fl.map((v, i) => v / ml + fh[i] / mh);
  T.drums = onsets(comb, 10, 1.6).map(i => { const nl = fl[i] / ml, nh = fh[i] / mh; const l = nl > 5 && nh > 5 ? 3 : nl > 1.5 * nh ? 0 : nh > 1.5 * nl ? 2 : 1; return { t: tOf(i), l, d: 0 }; });
  const ob = onsets(fl, 20, 1.5), bb = buckets(ob, i => zc[i]);
  T.bass = ob.map(i => ({ t: tOf(i), l: bb(i), d: 0 }));
  const og = onsets(fm, 12, 1.4), bg = buckets(og, i => zc[i]);
  T.guitar = og.map(i => ({ t: tOf(i), l: bg(i), d: 0 }));
  const ov = onsets(fm.map((v, i) => v + fh[i] * .5), 35, 1.3), bv = buckets(ov, i => zc[i]);
  T.vocals = ov.map((i, k) => { const t = tOf(i), nx = k + 1 < ov.length ? tOf(ov[k + 1]) : t + 1, d = Math.min(nx - t - .08, 1.5); return { t, l: bv(i), d: d > .35 ? d : 0 }; });
  return T;
}

// ---------- Nätverk (PeerJS, värden är nav) ----------
let net = null; // {peer, host, conns:Map, hostConn, offset}
const me = { id: 'me', name: localStorage.jfName || '', instr: localStorage.jfInstr || 'guitar', diff: localStorage.jfDiff || 'medium' };
let room = { code: '', players: {}, songKey: null, songTitle: '' };
let curSong = null, curKey = null, screen = 'home';
const hostNow = () => Date.now() + (net?.offset || 0);
const sendAll = msg => net?.conns?.forEach(c => c.open && c.send(msg));
const toHost = msg => net?.hostConn?.open && net.hostConn.send(msg);

function newPeer(id) { return new Peer(id, { debug: 1 }); }
function createRoom() {
  const code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');
  const peer = newPeer('jamfest-' + code);
  net = { peer, host: true, conns: new Map(), offset: 0 };
  peer.on('open', id => { me.id = id; room = { code, players: { [id]: pub(me) }, songKey: null, songTitle: '' }; location.hash = code; showLobby(); });
  peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); createRoom(); } else { toast('Nätverksfel: ' + e.type); } });
  peer.on('connection', c => {
    c.on('open', () => net.conns.set(c.peer, c));
    c.on('data', d => hostRecv(c, d));
    c.on('close', () => { net.conns.delete(c.peer); delete room.players[c.peer]; broadcastLobby(); });
  });
}
function joinRoom(code) {
  code = code.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return toast('Rumskoden är 4 bokstäver');
  const peer = newPeer();
  net = { peer, host: false, offset: 0 };
  peer.on('open', id => {
    me.id = id;
    const c = peer.connect('jamfest-' + code, { reliable: true });
    net.hostConn = c; room.code = code;
    c.on('open', () => { c.send({ type: 'hello', p: pub(me) }); for (let i = 0; i < 5; i++) setTimeout(() => c.send({ type: 'ping', c: Date.now() }), i * 300); });
    c.on('data', clientRecv);
    c.on('close', () => { toast('Värden lämnade rummet'); leave(); });
  });
  peer.on('error', e => { toast(e.type === 'peer-unavailable' ? 'Hittade inget rum med den koden' : 'Nätverksfel: ' + e.type); leave(); });
}
const pub = p => ({ name: p.name, instr: p.instr, diff: p.diff, ready: null, score: 0, combo: 0 });
function broadcastLobby() { sendAll({ type: 'lobby', room }); if (screen === 'lobby') renderLobbyParts(); }
function hostRecv(c, d) {
  const p = room.players[c.peer];
  switch (d.type) {
    case 'hello': room.players[c.peer] = d.p; if (curSong && curKey?.startsWith('c:')) c.send({ type: 'song', key: curKey, song: transferable(curSong) }); broadcastLobby(); break;
    case 'ping': c.send({ type: 'pong', c: d.c, h: Date.now() }); break;
    case 'instr': if (p) { p.instr = d.instr; p.diff = d.diff; broadcastLobby(); } break;
    case 'ready': if (p) { p.ready = d.key; broadcastLobby(); } break;
    case 'score': if (p) Object.assign(p, d.s); break;
  }
}
let syncSamples = [];
async function clientRecv(d) {
  switch (d.type) {
    case 'pong': { const now = Date.now(), rtt = now - d.c; syncSamples.push({ rtt, off: d.h + rtt / 2 - now }); syncSamples.sort((a, b) => a.rtt - b.rtt); net.offset = syncSamples[0].off; break; }
    case 'lobby': {
      const changed = d.room.songKey !== room.songKey; room = d.room;
      if (changed && room.songKey && !room.songKey.startsWith('c:')) {
        const e = LIB.find(x => x.key === room.songKey);
        if (e) { curSong = await e.load(); curKey = e.key; await audioBufferOf(curSong).catch(() => { }); toHost({ type: 'ready', key: curKey }); }
      }
      if (screen === 'lobby') renderLobbyParts(); break;
    }
    case 'song': curSong = d.song; curKey = d.key; await audioBufferOf(curSong).catch(() => { }); toHost({ type: 'ready', key: curKey }); break;
    case 'start': if (curKey === d.key) startGame(d.at); else toast('Låten hann inte laddas'); break;
    case 'scores': room.players = d.players; break;
  }
}
const transferable = s => ({ title: s.title, artist: s.artist, bpm: s.bpm, tracks: s.tracks, audio: s.audio || null });
function leave() { try { net?.peer?.destroy(); } catch { } net = null; location.hash = ''; showHome(); }

// ---------- Skärmar ----------
function showHome() {
  screen = 'home'; cv.hidden = true; app.hidden = false;
  const code = location.hash.slice(1).toUpperCase();
  app.innerHTML = `<div class="home">
    <div class="logo">JAMFEST</div>
    <p class="sub">Starta ett band med kompisar. Välj instrument, träffa noterna och låt låten leva!</p>
    <div class="card">
      <input id="name" maxlength="16" placeholder="Ditt namn" value="${esc(me.name)}">
      <button id="solo" class="big">Spela solo</button>
      <button id="host">Skapa rum</button>
      <span class="or">eller gå med i ett rum</span>
      <div class="row"><input id="code" maxlength="4" placeholder="KOD" value="${esc(code)}" style="text-transform:uppercase;letter-spacing:.2em"><button id="join">Gå med</button></div>
    </div>
    <div class="keys"><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd> spelar noter · <kbd>␣</kbd> Overdrive · funkar med touch</div>
  </div>`;
  const nm = () => { me.name = $('#name').value.trim() || 'Spelare' + Math.floor(Math.random() * 100); localStorage.jfName = me.name; audio(); };
  $('#solo').onclick = () => { nm(); net = null; room = { code: '', players: { me: pub(me) }, songKey: null }; me.id = 'me'; showLobby(); };
  $('#host').onclick = () => { nm(); createRoom(); };
  $('#join').onclick = () => { nm(); joinRoom($('#code').value); };
  if (code) $('#name').focus();
}

function showLobby() {
  screen = 'lobby'; cv.hidden = true; app.hidden = false;
  const isHost = !net || net.host;
  app.innerHTML = `<div class="lobby">
    <header><div class="logo small">JAMFEST</div>
      <div class="code">${net ? `Rumskod <b>${esc(room.code)}</b><button id="copy" class="ghost">Kopiera länk</button>` : '<b>SOLO</b>'}<button id="leave" class="ghost">Lämna</button></div></header>
    <section class="panel"><h2>Bandet</h2><div id="players"></div>
      <h3>Ditt instrument</h3><div class="instrs">${Object.entries(INSTR).map(([k, [n, i]]) => `<button class="instr" data-i="${k}"><span>${i}</span>${n}</button>`).join('')}</div>
      <h3>Svårighet</h3><div class="diffs">${Object.entries(DIFFS).map(([k, [n]]) => `<button data-d="${k}">${n}</button>`).join('')}</div></section>
    <section class="panel"><h2>Låtar</h2>${isHost ? '' : '<p class="muted">Värden väljer låt.</p>'}<div class="songs" id="songs"></div>
      ${isHost ? '<button id="upload" class="ghost">+ Lägg upp egen låt</button>' : ''}</section>
    <section class="panel"><h2>Redo?</h2><div>Låt: <b id="sel">–</b></div>
      ${isHost ? '<button id="start" class="big">STARTA!</button>' : '<p class="muted">Väntar på att värden startar…</p>'}
      <div id="status"></div>
      <div class="keys"><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd> noter, håll in på långa noter</div>
      <div class="keys"><kbd>␣</kbd> Overdrive (dubbla poäng) när mätaren är halvfull</div>
      <label class="muted">Fördröjning (ms) <input id="cal" type="number" step="10" value="${+localStorage.jfCal || 0}" style="width:6rem"></label></section>
  </div>`;
  $('#leave').onclick = leave;
  if ($('#copy')) $('#copy').onclick = () => { navigator.clipboard?.writeText(location.origin + location.pathname + '#' + room.code); toast('Länk kopierad!'); };
  app.querySelectorAll('.instr').forEach(b => b.onclick = () => { me.instr = localStorage.jfInstr = b.dataset.i; updateMe(); });
  app.querySelectorAll('.diffs button').forEach(b => b.onclick = () => { me.diff = localStorage.jfDiff = b.dataset.d; updateMe(); });
  $('#cal').onchange = e => localStorage.jfCal = e.target.value;
  if ($('#upload')) $('#upload').onclick = showUpload;
  if ($('#start')) $('#start').onclick = hostStart;
  renderLobbyParts();
}
function updateMe() {
  const p = room.players[me.id]; if (p) { p.instr = me.instr; p.diff = me.diff; }
  if (net && !net.host) toHost({ type: 'instr', instr: me.instr, diff: me.diff }); else broadcastLobby();
  renderLobbyParts();
}
function renderLobbyParts() {
  if (screen !== 'lobby') return;
  const isHost = !net || net.host;
  $('#players').innerHTML = Object.entries(room.players).map(([id, p]) =>
    `<div class="player"><span class="ic">${INSTR[p.instr]?.[1] || '🎵'}</span><span class="nm">${esc(p.name)}${id === me.id ? ' (du)' : ''}${net && id === 'jamfest-' + room.code ? ' 👑' : ''}</span><small class="muted">${DIFFS[p.diff]?.[0] || ''}</small>${net ? `<span class="dot ${p.ready === room.songKey && room.songKey ? 'on' : ''}" title="Låten laddad"></span>` : ''}</div>`).join('');
  app.querySelectorAll('.instr').forEach(b => b.classList.toggle('on', b.dataset.i === me.instr));
  app.querySelectorAll('.diffs button').forEach(b => b.classList.toggle('on', b.dataset.d === me.diff));
  $('#songs').innerHTML = LIB.map(s => `<div class="song ${s.key === room.songKey ? 'on' : ''}" data-k="${esc(s.key)}"><div class="t"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></div><span class="tag ${s.tag}">${s.tag}</span>${s.tag === 'Egen' && isHost ? `<button data-x="exp" title="Exportera">⬇</button><button data-x="del" title="Ta bort">✕</button>` : ''}</div>`).join('');
  $('#songs').querySelectorAll('.song').forEach(el => el.onclick = async e => {
    const s = LIB.find(x => x.key === el.dataset.k), act = e.target.dataset.x;
    if (act === 'del') { if (confirm(`Ta bort "${s.title}"?`)) { await DB.del(s.id); await loadLibrary(); renderLobbyParts(); } return; }
    if (act === 'exp') return exportSong(await s.load());
    if (isHost) selectSong(s);
  });
  const e = LIB.find(x => x.key === room.songKey);
  $('#sel').textContent = e ? `${e.title} – ${e.artist}` : room.songTitle || '–';
  if (isHost && $('#start')) {
    const notReady = net ? Object.entries(room.players).filter(([id, p]) => id !== me.id && p.ready !== room.songKey).map(([, p]) => p.name) : [];
    $('#start').disabled = !curSong || curKey !== room.songKey || notReady.length > 0;
    $('#status').textContent = !room.songKey ? 'Välj en låt' : notReady.length ? 'Laddar låt hos: ' + notReady.join(', ') : net ? `${Object.keys(room.players).length} i bandet – kör!` : '';
  }
}
async function selectSong(entry) {
  room.songKey = entry.key; room.songTitle = entry.title; curSong = null; renderLobbyParts();
  const s = await entry.load();
  try { await audioBufferOf(s); } catch { toast('Kunde inte läsa ljudfilen'); }
  if (room.songKey !== entry.key) return;
  curSong = s; curKey = entry.key; if (room.players[me.id]) room.players[me.id].ready = entry.key;
  if (net && entry.key.startsWith('c:')) sendAll({ type: 'song', key: entry.key, song: transferable(s) });
  broadcastLobby();
}
function hostStart() {
  if (!curSong) return;
  const at = Date.now() + (net ? 4000 : 3000);
  sendAll({ type: 'start', at, key: curKey });
  startGame(at);
}
function exportSong(s) {
  const out = { title: s.title, artist: s.artist, bpm: s.bpm, audio: s.audio ? (s.audioName || 'lat.mp3') : undefined, tracks: s.tracks };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = (s.title || 'lat').replace(/[^\wåäöÅÄÖ -]/g, '') + '.json'; a.click();
}

// ---------- Ladda upp ----------
function showUpload() {
  modal.hidden = false;
  modal.innerHTML = `<div class="card"><h2 style="font-family:'Lilita One';font-weight:400">Lägg upp egen låt</h2>
    <label>Titel<input id="u-title" maxlength="60" required></label>
    <label>Artist<input id="u-artist" maxlength="60"></label>
    <label>Ljudfil (mp3, ogg, wav)<input id="u-audio" type="file" accept="audio/*"></label>
    <div class="opts">
      <label><input type="radio" name="m" value="auto" checked> Skapa noter automatiskt från ljudet</label>
      <label><input type="radio" name="m" value="rec"> Spela in noterna själv (tryck D F J K i takt)</label>
      <label><input type="radio" name="m" value="json"> Importera noter från JSON-fil</label>
    </div>
    <label id="u-jsonl" hidden>Chart-fil (.json)<input id="u-json" type="file" accept=".json,application/json"></label>
    <label id="u-recl" hidden>Instrument att spela in<select id="u-rec">${Object.entries(INSTR).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select><small class="muted">Övriga instrument skapas automatiskt. Du kan spela in fler senare genom att ladda upp igen.</small></label>
    <div id="u-msg" class="muted"></div>
    <div class="row"><button id="u-cancel" class="ghost">Avbryt</button><button id="u-ok" style="flex:1">Spara låt</button></div></div>`;
  const mode = () => modal.querySelector('input[name=m]:checked').value;
  modal.querySelectorAll('input[name=m]').forEach(r => r.onchange = () => { $('#u-jsonl').hidden = mode() !== 'json'; $('#u-recl').hidden = mode() !== 'rec'; });
  $('#u-cancel').onclick = () => modal.hidden = true;
  $('#u-ok').onclick = async () => {
    const msg = t => $('#u-msg').textContent = t;
    const af = $('#u-audio').files[0], jf = $('#u-json').files[0], m = mode();
    let title = $('#u-title').value.trim(), artist = $('#u-artist').value.trim() || 'Okänd';
    if (m !== 'json' && !af) return msg('Välj en ljudfil.');
    if (m === 'json' && !jf) return msg('Välj en JSON-fil.');
    $('#u-ok').disabled = true;
    try {
      let tracks, ab = null, buf = null;
      if (af) { if (af.size > 40e6) throw new Error('Ljudfilen är för stor (max 40 MB).'); ab = await af.arrayBuffer(); msg('Läser ljud…'); buf = await audio().decodeAudioData(ab.slice(0)); }
      if (m === 'json') {
        const j = JSON.parse(await jf.text()); tracks = validateTracks(j.tracks);
        title ||= j.title; if (artist === 'Okänd' && j.artist) artist = j.artist;
      } else { msg('Analyserar låten…'); await new Promise(r => setTimeout(r, 30)); tracks = autoChart(buf); }
      if (!title) throw new Error('Skriv en titel.');
      const song = { title, artist, tracks, audio: ab, audioName: af?.name };
      if (m === 'rec') { modal.hidden = true; return recordMode(song, buf, $('#u-rec').value); }
      await saveCustom(song); modal.hidden = true;
    } catch (e) { msg('Fel: ' + e.message); $('#u-ok').disabled = false; }
  };
}
function validateTracks(t) {
  if (!t || typeof t !== 'object') throw new Error('JSON saknar "tracks"');
  const out = {};
  for (const k of Object.keys(INSTR)) out[k] = (Array.isArray(t[k]) ? t[k] : [])
    .filter(n => Number.isFinite(n?.t) && n.l >= 0 && n.l < 4)
    .map(n => ({ t: +n.t, l: n.l | 0, d: Math.max(0, +n.d || 0), ...(Number.isFinite(n.m) ? { m: +n.m } : {}) }))
    .sort((a, b) => a.t - b.t);
  if (!Object.values(out).some(a => a.length)) throw new Error('Inga giltiga noter hittades');
  return out;
}
async function saveCustom(song) {
  const id = await DB.put(song); await loadLibrary(); toast(`"${song.title}" sparad!`);
  if (screen === 'lobby') { renderLobbyParts(); selectSong(LIB.find(x => x.key === 'c:' + id)); }
}

// ---------- Inspelningsläge ----------
function recordMode(song, buf, instr) {
  screen = 'rec'; app.innerHTML = ''; cv.hidden = false; resize();
  const notes = [], down = {}, start = audio().currentTime + 2;
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(master); src.start(start);
  const now = () => ctx.currentTime - start - (+localStorage.jfCal || 0) / 1000;
  const kd = e => { const l = KEYMAP[e.key.toLowerCase()]; if (l == null || e.repeat) return; down[l] = now(); flash[l] = 1; if (e.key === 'Escape') finish(); };
  const ku = e => { const l = KEYMAP[e.key.toLowerCase()]; if (l == null || down[l] == null) return; const t = down[l], d = now() - t; notes.push({ t, l, d: d > .3 ? d : 0 }); down[l] = null; };
  const esc_ = e => { if (e.key === 'Escape') finish(); };
  const flash = [0, 0, 0, 0]; let done = false;
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('keydown', esc_);
  src.onended = finish;
  function finish() {
    if (done) return; done = true; try { src.stop(); } catch { }
    removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('keydown', esc_);
    if (notes.length) song.tracks[instr] = notes.sort((a, b) => a.t - b.t);
    saveCustom(song).then(showLobby);
  }
  (function loop() {
    if (done) return;
    const W = cv.width, H = cv.height, t = now();
    g2.fillStyle = '#12052a'; g2.fillRect(0, 0, W, H);
    g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.font = `${40 * dpr}px 'Lilita One'`;
    g2.fillText(t < 0 ? `Spelar in ${INSTR[instr][0]} om ${Math.ceil(-t)}…` : `● REC ${t.toFixed(1)}s / ${buf.duration.toFixed(0)}s`, W / 2, H * .2);
    g2.font = `${18 * dpr}px Rubik`; g2.fillText(`${notes.length} noter · tryck/håll D F J K i takt · Esc för att spara`, W / 2, H * .2 + 40 * dpr);
    const lw = Math.min(W / 5, 160 * dpr);
    for (let l = 0; l < 4; l++) {
      const x = W / 2 + (l - 2) * lw, a = down[l] != null ? 1 : flash[l] *= .9;
      g2.fillStyle = COLORS[l]; g2.globalAlpha = .25 + .75 * a; g2.beginPath(); g2.arc(x + lw / 2, H * .6, lw * .38, 0, 7); g2.fill(); g2.globalAlpha = 1;
      g2.fillStyle = '#000'; g2.font = `${30 * dpr}px 'Lilita One'`; g2.fillText('DFJK'[l], x + lw / 2, H * .6 + 10 * dpr);
    }
    requestAnimationFrame(loop);
  })();
}

// ---------- Spelet ----------
let G = null, dpr = 1;
function resize() { dpr = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
addEventListener('resize', resize);
function prepTrack(notes, gap) {
  const out = []; let last = -1e9;
  for (const n of notes || []) if (n.t - last >= gap) { out.push({ ...n, j: null }); last = n.t; }
  return out;
}
async function startGame(atMs) {
  const song = curSong; audio();
  const buf = await audioBufferOf(song).catch(() => null);
  const instr = me.instr, notes = prepTrack(song.tracks[instr], DIFFS[me.diff][1]);
  const delay = Math.max(1, (atMs - hostNow()) / 1000);
  const start = ctx.currentTime + delay;
  let end = Math.max(0, ...Object.values(song.tracks).flat().map(n => n.t + (n.d || 0))) + 2.5;
  if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(master); s.start(start); end = Math.max(end, buf.duration + .5); G && G.src?.stop?.(); var src = s; }
  // Synt-låtar: spela de instrument som du inte spelar automatiskt
  const auto = buf ? [] : Object.entries(song.tracks).filter(([k]) => k !== instr).flatMap(([k, ns]) => ns.map(n => ({ k, n }))).sort((a, b) => a.n.t - b.n.t);
  G = { song, instr, notes, buf, src, start, end, auto, ap: 0, ptr: 0, score: 0, combo: 0, maxCombo: 0, hits: 0, perfect: 0, judged: 0, od: 0, odOn: false, held: [null, null, null, null], press: [0, 0, 0, 0], fx: [], pop: null, lastSend: 0, done: false, cal: (+localStorage.jfCal || 0) / 1000, bpm: song.bpm };
  screen = 'game'; app.hidden = true; cv.hidden = false; resize();
  requestAnimationFrame(frame);
}
const songTime = () => ctx.currentTime - G.start - G.cal;
const mult = () => Math.min(4, 1 + Math.floor(G.combo / 10));

function hit(lane) {
  if (!G || G.done) return;
  G.press[lane] = 1;
  const now = songTime();
  for (let i = G.ptr; i < G.notes.length; i++) {
    const n = G.notes[i]; if (n.t > now + WIN) break;
    if (n.j || n.l !== lane || Math.abs(n.t - now) > WIN) continue;
    const perfect = Math.abs(n.t - now) < PERFECT;
    n.j = 'hit'; G.combo++; G.hits++; G.judged++; if (perfect) G.perfect++;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    G.score += (perfect ? 100 : 70) * mult() * (G.odOn ? 2 : 1);
    if (!G.odOn) G.od = Math.min(100, G.od + 1.2);
    if (!G.buf) playNote(G.instr, n, ctx.currentTime);
    if (n.d > .15) G.held[lane] = n;
    G.pop = { txt: perfect ? 'PERFEKT!' : 'BRA', c: perfect ? '#ffd84a' : '#fff', t: performance.now() };
    for (let k = 0; k < 10; k++) G.fx.push({ l: lane, x: 0, y: 0, vx: (Math.random() - .5) * 8, vy: -Math.random() * 9 - 2, life: 1 });
    return;
  }
}
function release(lane) {
  if (!G) return;
  const n = G.held[lane]; if (n && songTime() < n.t + n.d - .12) n.broken = true;
  G.held[lane] = null;
}
function overdrive() { if (G && !G.odOn && G.od >= 50) { G.odOn = true; G.pop = { txt: 'OVERDRIVE!', c: '#22e6ff', t: performance.now() }; } }

function update(dt) {
  const now = songTime();
  for (let l = 0; l < 4; l++) {
    const n = G.held[l]; if (!n) continue;
    if (now >= n.t + n.d) G.held[l] = null; else G.score += dt * 60 * mult() * (G.odOn ? 2 : 1);
  }
  while (G.ptr < G.notes.length && G.notes[G.ptr].j) G.ptr++;
  for (let i = G.ptr; i < G.notes.length; i++) {
    const n = G.notes[i]; if (n.t > now - WIN) break;
    if (!n.j) { n.j = 'miss'; G.judged++; G.combo = 0; if (G.buf) missSound(); G.pop = { txt: 'MISS', c: '#ff4f7b', t: performance.now() }; }
  }
  if (G.odOn) { G.od -= dt * 10; if (G.od <= 0) { G.od = 0; G.odOn = false; } }
  while (G.ap < G.auto.length && G.auto[G.ap].n.t < now + G.cal + .25) { const a = G.auto[G.ap++]; playNote(a.k, a.n, G.start + a.n.t); }
  for (const p of G.fx) { p.x += p.vx; p.y += p.vy; p.vy += .5; p.life -= dt * 2; }
  G.fx = G.fx.filter(p => p.life > 0);
  G.press = G.press.map((v, l) => G.held[l] || keysDown.has(l) ? 1 : v * .85);
  const s = { score: Math.round(G.score), combo: G.combo, acc: G.judged ? G.hits / G.judged : 1 };
  if (performance.now() - G.lastSend > 300) {
    G.lastSend = performance.now();
    if (room.players[me.id]) Object.assign(room.players[me.id], s);
    if (net?.host) sendAll({ type: 'scores', players: room.players }); else toHost({ type: 'score', s });
  }
  if (now > G.end) finishGame();
}

let lastT = 0;
function frame(ts) {
  if (!G || G.done) return;
  const dt = Math.min(.05, (ts - lastT) / 1000 || 0); lastT = ts;
  update(dt); if (G.done) return; draw();
  requestAnimationFrame(frame);
}
function draw() {
  const W = cv.width, H = cv.height, now = songTime(), D = dpr;
  const bg = g2.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, G.odOn ? '#04384a' : '#2a0a5e'); bg.addColorStop(1, '#0b0318');
  g2.fillStyle = bg; g2.fillRect(0, 0, W, H);
  const hitY = H * .84, hor = H * .1, K = 3, view = 1.7, lw = Math.min(W * .15, 120 * D), cx = W / 2;
  const sc = z => 1 / (1 + K * z), Y = z => hitY - (hitY - hor) * (1 - sc(z)) / (1 - sc(1)), X = (p, z) => cx + p * lw * sc(z);
  // motorväg
  g2.beginPath(); g2.moveTo(X(-2, -.05), Y(-.05) + lw * .4); g2.lineTo(X(-2, 1), Y(1)); g2.lineTo(X(2, 1), Y(1)); g2.lineTo(X(2, -.05), Y(-.05) + lw * .4); g2.closePath();
  const hw = g2.createLinearGradient(0, hor, 0, hitY); hw.addColorStop(0, 'rgba(20,0,40,0)'); hw.addColorStop(1, G.odOn ? 'rgba(10,80,110,.9)' : 'rgba(30,5,70,.92)');
  g2.fillStyle = hw; g2.fill();
  g2.strokeStyle = G.odOn ? '#22e6ff' : '#b04dff'; g2.lineWidth = 3 * D; g2.stroke();
  g2.strokeStyle = 'rgba(255,255,255,.12)'; g2.lineWidth = 1.5 * D;
  for (let p = -1; p <= 1; p++) { g2.beginPath(); g2.moveTo(X(p, 0), Y(0)); g2.lineTo(X(p, 1), Y(1)); g2.stroke(); }
  if (G.bpm) { const beat = 60 / G.bpm; for (let b = Math.ceil(now / beat); b * beat < now + view; b++) { const z = (b * beat - now) / view; g2.strokeStyle = `rgba(255,255,255,${b % 4 ? .07 : .2})`; g2.beginPath(); g2.moveTo(X(-2, z), Y(z)); g2.lineTo(X(2, z), Y(z)); g2.stroke(); } }
  // mål
  for (let l = 0; l < 4; l++) {
    const x = X(l - 1.5, 0), p = G.press[l];
    g2.fillStyle = 'rgba(0,0,0,.5)'; g2.beginPath(); g2.ellipse(x, hitY, lw * .4, lw * .2, 0, 0, 7); g2.fill();
    g2.lineWidth = 4 * D; g2.strokeStyle = COLORS[l]; g2.shadowColor = COLORS[l]; g2.shadowBlur = p * 30 * D; g2.stroke(); g2.shadowBlur = 0;
    if (p > .1) { g2.globalAlpha = p * .5; g2.fillStyle = COLORS[l]; g2.fill(); g2.globalAlpha = 1; }
    g2.fillStyle = 'rgba(255,255,255,.6)'; g2.font = `${14 * D}px Rubik`; g2.textAlign = 'center'; g2.fillText('DFJK'[l], x, hitY + lw * .4);
  }
  // noter (bakifrån och fram)
  for (let i = G.notes.length - 1; i >= G.ptr - 30 && i >= 0; i--) {
    const n = G.notes[i], dt = n.t - now;
    if (dt > view || n.t + (n.d || 0) < now - .3) continue;
    const p = n.l - 1.5, col = n.j === 'miss' ? '#555' : G.odOn ? '#22e6ff' : COLORS[n.l];
    if (n.d > .15) {
      const z0 = Math.max(0, dt / view), z1 = Math.min(1, (dt + n.d) / view);
      if (z1 > z0 && !(n.j === 'hit' && !G.held[n.l] && dt < 0)) {
        g2.fillStyle = col; g2.globalAlpha = n.broken ? .25 : .7;
        g2.beginPath(); g2.moveTo(X(p - .12, z0), Y(z0)); g2.lineTo(X(p - .12, z1), Y(z1)); g2.lineTo(X(p + .12, z1), Y(z1)); g2.lineTo(X(p + .12, z0), Y(z0)); g2.fill(); g2.globalAlpha = 1;
      }
    }
    if (n.j === 'hit' || dt < -WIN) continue;
    const z = Math.max(0, dt / view), s = sc(z), x = X(p, z), y = Y(z), w = lw * .38 * s, h = lw * .17 * s;
    g2.fillStyle = col; g2.shadowColor = col; g2.shadowBlur = 15 * D * s;
    g2.beginPath(); g2.roundRect(x - w, y - h, w * 2, h * 2, h); g2.fill(); g2.shadowBlur = 0;
    g2.fillStyle = 'rgba(255,255,255,.75)'; g2.beginPath(); g2.roundRect(x - w * .7, y - h * .7, w * 1.4, h * .6, h * .3); g2.fill();
  }
  for (const f of G.fx) { g2.globalAlpha = Math.max(0, f.life); g2.fillStyle = COLORS[f.l]; g2.beginPath(); g2.arc(X(f.l - 1.5, 0) + f.x * D, hitY + f.y * D, 4 * D, 0, 7); g2.fill(); }
  g2.globalAlpha = 1;
  // HUD
  g2.textAlign = 'right'; g2.fillStyle = '#fff'; g2.font = `${44 * D}px 'Lilita One'`;
  g2.fillText(Math.round(G.score).toLocaleString('sv'), W - 24 * D, 60 * D);
  g2.font = `${22 * D}px 'Lilita One'`; g2.fillStyle = '#ffd84a';
  g2.fillText(`x${mult() * (G.odOn ? 2 : 1)}  ·  ${G.combo} i rad`, W - 24 * D, 92 * D);
  const mx = X(2, 0) + 24 * D, mh = H * .4;
  g2.fillStyle = 'rgba(255,255,255,.12)'; g2.fillRect(mx, hitY - mh, 14 * D, mh);
  g2.fillStyle = G.odOn ? '#22e6ff' : G.od >= 50 ? '#7ff7ff' : '#3c8fa0'; g2.fillRect(mx, hitY - mh * G.od / 100, 14 * D, mh * G.od / 100);
  g2.fillStyle = '#fff'; g2.fillRect(mx - 3 * D, hitY - mh * .5, 20 * D, 2 * D);
  const prog = Math.max(0, Math.min(1, now / G.end)); g2.fillStyle = 'rgba(255,255,255,.15)'; g2.fillRect(0, 0, W, 5 * D); g2.fillStyle = '#f107a3'; g2.fillRect(0, 0, W * prog, 5 * D);
  g2.textAlign = 'left'; g2.font = `${22 * D}px 'Lilita One'`; g2.fillStyle = '#fff';
  g2.fillText(`${INSTR[G.instr][1]} ${G.song.title}`, 24 * D, 44 * D);
  g2.font = `${15 * D}px Rubik`; g2.fillStyle = 'rgba(255,255,255,.7)'; g2.fillText(`${G.song.artist} · ${DIFFS[me.diff][0]}`, 24 * D, 68 * D);
  if (net) {
    const ps = Object.entries(room.players).sort((a, b) => b[1].score - a[1].score);
    ps.forEach(([id, p], i) => {
      const y = 110 * D + i * 34 * D;
      g2.fillStyle = id === me.id ? 'rgba(255,216,74,.25)' : 'rgba(0,0,0,.35)'; g2.beginPath(); g2.roundRect(18 * D, y - 22 * D, 230 * D, 30 * D, 8 * D); g2.fill();
      g2.fillStyle = '#fff'; g2.font = `${15 * D}px Rubik`; g2.fillText(`${INSTR[p.instr]?.[1] || ''} ${p.name}`.slice(0, 18), 28 * D, y);
      g2.textAlign = 'right'; g2.fillText((p.score || 0).toLocaleString('sv'), 240 * D, y); g2.textAlign = 'left';
    });
  }
  if (G.pop) {
    const age = (performance.now() - G.pop.t) / 1000;
    if (age < .6) { g2.globalAlpha = 1 - age / .6; g2.textAlign = 'center'; g2.fillStyle = G.pop.c; g2.font = `${(34 + age * 20) * D}px 'Lilita One'`; g2.fillText(G.pop.txt, cx, hitY - lw * 1.2 - age * 30 * D); g2.globalAlpha = 1; }
  }
  if (now < 0) { g2.textAlign = 'center'; g2.fillStyle = '#fff'; g2.font = `${120 * D}px 'Lilita One'`; g2.fillText(Math.ceil(-now), cx, H * .45); }
  if (!G.notes.length) { g2.textAlign = 'center'; g2.font = `${20 * D}px Rubik`; g2.fillStyle = '#fff'; g2.fillText('Inga noter för det här instrumentet – njut av låten!', cx, H * .5); }
}

function finishGame() {
  G.done = true; try { G.src?.stop(); } catch { }
  const acc = G.judged ? G.hits / G.judged : 0, stars = acc > .97 ? 5 : acc > .9 ? 4 : acc > .75 ? 3 : acc > .5 ? 2 : 1;
  const mine = { score: Math.round(G.score), combo: G.combo, acc };
  if (room.players[me.id]) Object.assign(room.players[me.id], mine);
  if (net?.host) sendAll({ type: 'scores', players: room.players }); else toHost({ type: 'score', s: mine });
  screen = 'results'; cv.hidden = true; app.hidden = false;
  const render = () => {
    if (screen !== 'results') return;
    const ps = Object.values(room.players).sort((a, b) => b.score - a.score);
    const band = ps.reduce((a, p) => a + (p.score || 0), 0);
    app.innerHTML = `<div class="results"><div class="logo small">${esc(G.song.title)}</div>
      <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</div>
      <div class="big-score">${mine.score.toLocaleString('sv')}</div>
      <div class="stats"><div><b>${(acc * 100).toFixed(1)}%</b>träffsäkerhet</div><div><b>${G.maxCombo}</b>längsta svit</div><div><b>${G.perfect}</b>perfekta</div><div><b>${G.notes.length - G.hits}</b>missar</div></div>
      ${net ? `<h2 style="font-family:'Lilita One';font-weight:400">Bandpoäng: ${band.toLocaleString('sv')}</h2><div class="rank">${ps.map((p, i) => `<div class="player"><b>${i + 1}.</b><span class="ic">${INSTR[p.instr]?.[1] || ''}</span><span class="nm">${esc(p.name)}</span><b>${(p.score || 0).toLocaleString('sv')}</b></div>`).join('')}</div>` : ''}
      <div class="row"><button id="again" class="big">Till lobbyn</button></div></div>`;
    $('#again').onclick = () => { clearInterval(iv); showLobby(); };
  };
  render(); const iv = setInterval(render, 1500);
}

// ---------- Input ----------
const keysDown = new Set();
addEventListener('keydown', e => {
  if (screen !== 'game') return;
  const l = KEYMAP[e.key.toLowerCase()];
  if (e.key === ' ') { e.preventDefault(); overdrive(); }
  if (e.key === 'Escape' && !net) { G.done = true; try { G.src?.stop(); } catch { } showLobby(); }
  if (l == null || e.repeat) return;
  keysDown.add(l); hit(l);
});
addEventListener('keyup', e => { const l = KEYMAP[e.key.toLowerCase()]; if (l == null) return; keysDown.delete(l); if (screen === 'game') release(l); });
const touchLane = new Map();
cv.addEventListener('pointerdown', e => {
  if (screen !== 'game') return;
  const lw = Math.min(cv.width * .15, 120 * dpr), x = e.clientX * dpr - cv.width / 2;
  if (e.clientY * dpr < cv.height * .45) return overdrive(); // tryck högt upp = overdrive
  const l = Math.max(0, Math.min(3, Math.floor(x / lw + 2)));
  touchLane.set(e.pointerId, l); keysDown.add(l); hit(l);
});
const up = e => { const l = touchLane.get(e.pointerId); if (l == null) return; touchLane.delete(e.pointerId); keysDown.delete(l); release(l); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

loadLibrary().then(showHome);
