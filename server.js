const express = require('express'), http = require('http'), path = require('path'), crypto = require('crypto');
const { Server } = require('socket.io');
const app = express(), srv = http.createServer(app), io = new Server(srv);
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_q, r) => r.send('ok'));

// ---- Mystery content: every cast member has a unique hand+shoe combo and first initial,
// so the letter (hand), photo (shoe) and code (initial) each independently prove the killer.
const CAST = [
  { n: 'Victor Lane', bio: 'Loyal butler of thirty years.', hand: 'right', shoe: 'boots', secret: 'You have been skimming from the wine cellar accounts.' },
  { n: 'Isabelle Crane', bio: "The victim's ambitious business partner.", hand: 'left', shoe: 'heels', secret: 'You planned to sell the company behind his back.' },
  { n: 'Maxwell Rook', bio: "Gambler and the victim's nephew.", hand: 'left', shoe: 'boots', secret: 'You owe dangerous people a great deal of money.' },
  { n: 'Delphine Vale', bio: 'Celebrated stage actress and old flame.', hand: 'right', shoe: 'heels', secret: 'You secretly met the victim the week before.' },
  { n: 'Thaddeus Pike', bio: 'The family physician.', hand: 'right', shoe: 'loafers', secret: 'You falsified a medical report for the victim.' },
  { n: 'Odette Marsh', bio: 'Quiet art dealer and collector.', hand: 'left', shoe: 'loafers', secret: 'A painting you sold the victim was a forgery.' },
  { n: 'Finn Ashby', bio: 'The young estate gardener.', hand: 'right', shoe: 'sneakers', secret: 'You were near the study earlier, hiding a stolen watch.' }
];
const HAND = {
  left: 'The ink is smudged along every line, the signature drag of a LEFT-handed writer.',
  right: 'The ink is crisp and the strokes slant forward with no smudging, typical of a RIGHT-handed writer.'
};
const SHOE = {
  boots: 'a deep heel and thick lugged sole: heavy BOOTS',
  heels: 'narrow round dents with no sole pattern: high HEELS',
  loafers: 'a smooth flat sole with a small tassel imprint: LOAFERS',
  sneakers: 'a fine waffle tread: SNEAKERS'
};
const TITLES = ['The Letter', 'The Photograph', 'The Code', 'The Handkerchief'];
const INTRO = 'Lord Edmund Ashcombe was found dead in his study at 9:40 PM. One of the guests did it. Four sealed envelopes hide the evidence. Find them, question everyone, and name the killer.';
const atbash = t => t.replace(/[A-Z]/g, c => String.fromCharCode(155 - c.charCodeAt(0)));
const MYST = [
  { t: 'Death at Ashcombe Manor', intro: INTRO, letter: 'The letter reads: "You will pay for what you did at Harrow House."', photo: 'A photo of the study floor shows a footprint beside the body', code: x => [caesar(x, 3), 'Caesar would shift by three.'] },
  { t: 'The Masquerade Murder', intro: 'Lady Vesper Hale was found dead behind the ballroom curtains at midnight, her mask still on. The killer is among the guests. Four sealed envelopes hold the evidence. Find them and unmask the murderer.', letter: 'A card found in her glove reads: "The mask slips tonight."', photo: 'A photo of the ballroom floor shows a footprint by the curtain', code: x => [caesar(x, 5), 'Shift every letter back by five.'] },
  { t: 'Last Train to Blackmoor', intro: 'Banker Silas Crowe was found dead in the dining car as the night train crossed the moor. Nobody could leave. Four sealed envelopes hide the proof. Find them before the train reaches the station.', letter: 'A telegram in his coat reads: "Meet me in the dining car or regret it."', photo: 'A photo of the carriage floor shows a footprint by the table', code: x => [atbash(x), 'Mirror the alphabet: A is Z, B is Y.'] }
];
const COUNTS = { 4: [0, 2], 5: [1, 2], 6: [1, 3], 7: [2, 3], 8: [2, 4], 9: [3, 4], 10: [3, 5], 11: [3, 6], 12: [4, 6] }; // [assistants, suspects]
const DUR = { intro: 120, hunt: 300, interrogate: 240, vote: 120 };
const NEXT = { intro: 'hunt', hunt: 'interrogate', interrogate: 'vote', vote: 'reveal' };

const rooms = new Map();
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[rnd(24)]).join(''); while (rooms.has(c)); return c; };
const clean = s => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, 20);
const isDet = p => p.role === 'lead' || p.role === 'assistant';
const caesar = (t, k) => t.replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 65 + k) % 26 + 65));

function addPlayer(r, name, host) {
  r.n = (r.n || 0) + 1;
  const p = { id: 'p' + r.n, token: crypto.randomBytes(8).toString('hex'), name, host, sid: null, role: null };
  r.players.push(p); return p;
}

function setup(r) {
  const [a, s] = COUNTS[r.players.length];
  const order = shuffle(r.players);
  order[0].role = 'lead';
  order.slice(1, 1 + a).forEach(p => p.role = 'assistant');
  const m = order[1 + a]; m.role = 'murderer';
  const sus = order.slice(2 + a); sus.forEach(p => p.role = 'suspect');
  const chars = shuffle(CAST).slice(0, s + 1);
  r.cast = shuffle([m, ...sus]).map((p, i) => ({ pid: p.id, char: chars[i] }));
  const mc = r.cast.find(c => c.pid === m.id).char;
  const decoy = shuffle(r.cast.filter(c => c.pid !== m.id))[0].char;
  const ini = c => c.n[0].toUpperCase();
  r.myst = MYST[r.pick >= 0 ? r.pick : rnd(MYST.length)]; const M = r.myst;
  const [enc, hint] = M.code('THE KILLERS FIRST NAME BEGINS WITH ' + ini(mc));
  r.clues = [
    { n: 1, title: TITLES[0], vis: 'all', text: HAND[mc.hand] + ' ' + M.letter },
    { n: 2, title: TITLES[1], vis: 'all', text: M.photo + ' with ' + SHOE[mc.shoe] + '.' },
    { n: 3, title: TITLES[2], vis: 'all', text: 'Scrawled nearby: "' + enc + '". A note beside it says: "' + hint + '"' },
    { n: 4, title: TITLES[3], vis: 'detectives', text: 'A handkerchief embroidered "' + ini(decoy) + '" lies by the door. Anyone could have dropped it earlier, or planted it.' }
  ];
  r.proof = [
    'The letter: the killer is ' + mc.hand + '-handed.',
    'The photograph: the killer wore ' + mc.shoe + '.',
    'The code: the killer\'s first name begins with ' + ini(mc) + '.',
    'Only ' + mc.n + ' matches all three.',
    'The handkerchief ("' + ini(decoy) + '") proves nothing: ' + decoy.n + ' is ' + decoy.hand + '-handed and wears ' + decoy.shoe + '.'
  ];
  r.unlocked = new Map(); r.votes = {}; r.chat = [];
  r.players.forEach(p => {
    const c = r.cast.find(x => x.pid === p.id);
    if (p.role === 'lead') p.secret = 'You lead the investigation. Coordinate your assistants. Your vote is the official accusation.';
    else if (p.role === 'assistant') p.secret = 'Search for envelopes, scan them, and report findings to your lead in the team chat.';
    else if (p.role === 'murderer') { p.char = c.char; p.secret = 'You are ' + c.char.n + ' and you killed Lord Ashcombe. You are ' + c.char.hand + '-handed and wear ' + c.char.shoe + '. Deflect, blame others, and stay alive past the final vote.'; }
    else { p.char = c.char; p.secret = 'You are ' + c.char.n + ' and you are innocent. You are ' + c.char.hand + '-handed and wear ' + c.char.shoe + '. Your secret: ' + c.char.secret + ' Guard it, but help the detectives find the killer.'; }
  });
}

function finish(r) {
  const m = r.players.find(p => p.role === 'murderer'), lead = r.players.find(p => p.role === 'lead');
  const tally = {}; Object.values(r.votes).forEach(t => tally[t] = (tally[t] || 0) + 1);
  let accused = r.votes[lead.id];
  if (!accused) { const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]; accused = top && top[0]; }
  const nm = pid => { const c = r.cast.find(x => x.pid === pid); return c ? c.char.n : null; };
  r.result = {
    win: accused === m.id ? 'detectives' : 'murderer', murderer: m.char.n, mplayer: m.name, accused: nm(accused), proof: r.proof,
    tally: Object.entries(tally).map(([pid, count]) => ({ name: nm(pid), count })).sort((a, b) => b.count - a.count),
    roles: r.players.map(p => ({ name: p.name, role: p.role }))
  };
}

function go(r, phase) {
  r.phase = phase;
  if (phase === 'reveal') finish(r);
  r.deadline = DUR[phase] ? Date.now() + DUR[phase] * 1000 : 0;
  push(r);
}

function snap(r, p) {
  const det = p.role && isDet(p);
  const s = { code: r.code, phase: r.phase, now: Date.now(), deadline: r.deadline || 0, isHost: p.host,
    players: r.players.map(q => ({ id: q.id, name: q.name, on: !!q.sid, host: q.host })) };
  if (r.phase === 'lobby') { s.mysteries = MYST.map(m => m.t); s.pick = r.pick; return s; }
  s.me = { id: p.id, name: p.name, role: p.role, secret: p.secret };
  s.intro = r.myst.intro; s.title = r.myst.t;
  s.cast = r.cast.map(c => ({ id: c.pid, name: c.char.n, bio: c.char.bio, player: r.players.find(q => q.id === c.pid).name }));
  s.team = det ? r.players.filter(isDet).map(q => q.name) : null;
  s.clues = r.clues.filter(c => r.unlocked.has(c.n)).map(c => {
    const by = r.unlocked.get(c.n);
    return (c.vis === 'all' || det) ? { n: c.n, title: c.title, text: c.text, vis: c.vis, by } : { n: c.n, title: c.title, locked: true, by };
  });
  s.chat = det ? r.chat : null;
  s.voted = !!r.votes[p.id]; s.votesIn = Object.keys(r.votes).length; s.total = r.players.length;
  if (r.phase === 'reveal') s.result = r.result;
  return s;
}
function push(r) { r.players.forEach(p => p.sid && io.to(p.sid).emit('state', snap(r, p))); }

setInterval(() => {
  const t = Date.now();
  for (const [k, r] of rooms) {
    if (r.deadline && t >= r.deadline) go(r, NEXT[r.phase]);
    if (t - r.created > 6 * 3600e3) rooms.delete(k);
  }
}, 1000);

io.on('connection', sock => {
  let room = null, me = null;
  const bind = (r, p) => { room = r; me = p; p.sid = sock.id; push(r); };
  sock.on('create', ({ name } = {}, cb) => {
    name = clean(name); if (!name) return cb({ ok: false, err: 'Enter your name.' });
    const r = { code: newCode(), players: [], phase: 'lobby', pick: -1, created: Date.now(), deadline: 0 };
    rooms.set(r.code, r); const p = addPlayer(r, name, true); bind(r, p);
    cb({ ok: true, code: r.code, pid: p.token });
  });
  sock.on('join', ({ name, code } = {}, cb) => {
    name = clean(name); const r = rooms.get(String(code || '').toUpperCase());
    if (!name) return cb({ ok: false, err: 'Enter your name.' });
    if (!r) return cb({ ok: false, err: 'Room not found. Check the code.' });
    if (r.phase !== 'lobby') return cb({ ok: false, err: 'This game has already started.' });
    if (r.players.length >= 12) return cb({ ok: false, err: 'This room is full (12 players).' });
    if (r.players.some(q => q.name.toLowerCase() === name.toLowerCase())) return cb({ ok: false, err: 'That name is taken in this room.' });
    const p = addPlayer(r, name, false); bind(r, p);
    cb({ ok: true, code: r.code, pid: p.token });
  });
  sock.on('rejoin', ({ code, pid } = {}, cb) => {
    const r = rooms.get(code), p = r && r.players.find(q => q.token === pid);
    if (!p) return cb({ ok: false }); bind(r, p); cb({ ok: true });
  });
  sock.on('leave', () => {
    if (!me) return;
    const r = room, p = me; room = null; me = null;
    if (r.phase === 'lobby') {
      r.players = r.players.filter(q => q !== p);
      if (!r.players.length) rooms.delete(r.code); else { if (p.host) r.players[0].host = true; push(r); }
    } else { p.sid = null; push(r); }
  });
  sock.on('start', () => {
    if (!me || !me.host || room.phase !== 'lobby' || room.players.length < 4) return;
    setup(room); go(room, 'intro');
  });
  sock.on('skip', () => { if (me && NEXT[room.phase] && (me.host || !room.players.some(q => q.host && q.sid))) go(room, NEXT[room.phase]); });
  sock.on('pick', i => { if (me && me.host && room.phase === 'lobby') { i = +i; room.pick = i >= 0 && i < MYST.length ? i : -1; push(room); } });
  sock.on('kick', id => {
    if (!me || !me.host || room.phase !== 'lobby') return;
    const p = room.players.find(q => q.id === id); if (!p || p === me) return;
    room.players = room.players.filter(q => q !== p); if (p.sid) io.to(p.sid).emit('kicked'); push(room);
  });
  sock.on('scan', (tok, cb) => {
    if (!me || !['hunt', 'interrogate'].includes(room.phase)) return cb({ ok: false, err: 'Scanning is not open right now.' });
    const m = /^HUNT\|([A-Z]{4})\|([1-4])$/.exec(String(tok).trim().toUpperCase());
    if (!m || m[1] !== room.code) return cb({ ok: false, err: 'This envelope belongs to a different game.' });
    const n = +m[2];
    if (room.unlocked.has(n)) return cb({ ok: true, msg: 'Already unlocked by ' + room.unlocked.get(n) + '.' });
    room.unlocked.set(n, me.name); push(room);
    cb({ ok: true, msg: (room.clues[n - 1].vis === 'all' || isDet(me)) ? 'Evidence unlocked. See the Vault.' : 'Evidence found. Only the detectives can read it: tell them.' });
  });
  sock.on('chat', text => {
    if (!me || !room.chat || !isDet(me)) return;
    text = String(text || '').slice(0, 200); if (!text) return;
    room.chat.push({ from: me.name, text }); room.chat = room.chat.slice(-100); push(room);
  });
  sock.on('vote', target => {
    if (!me || room.phase !== 'vote' || room.votes[me.id] || target === me.id || !room.cast.some(c => c.pid === target)) return;
    room.votes[me.id] = target;
    if (Object.keys(room.votes).length === room.players.length) go(room, 'reveal'); else push(room);
  });
  sock.on('disconnect', () => { if (me && me.sid === sock.id) { me.sid = null; push(room); } });
});
srv.listen(process.env.PORT || 3000, () => console.log('THE HUNT running'));
