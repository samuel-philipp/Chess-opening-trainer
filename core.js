// Lesson data, move grading and saved progress. No DOM code in here.
const Chess = window.Chess;
export const OPS = window.OPENINGS;
const EV = window.EVALS;

export const GRADES = {
  best: ['★', 'Best move'], good: ['✓', 'Good move'], book: ['✓', 'Repertoire move'],
  inacc: ['?!', 'Inaccuracy'], mist: ['?', 'Mistake'], blun: ['??', 'Blunder'],
};
export const TYPES = { line: 'Variation', set: 'Trap you set', avoid: 'Trap to avoid' };
export const FREQ = { 3: 'Very common', 2: 'Common', 1: 'Less common' };
export const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

// "e4 e5 {note} Nf3" -> one step per move, each note attached to the move before it
export function parse(text) {
  const c = new Chess(), out = [];
  for (const t of text.match(/\{[^}]*\}|\S+/g)) {
    if (t[0] == '{') { out.at(-1).note = t.slice(1, -1); continue; }
    const before = c.fen(), m = c.move(t);
    out.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), before, after: c.fen(), color: m.color });
  }
  return out;
}
const sharedMoves = (text, start) => {
  const a = text.replace(/\{[^}]*\}/g, ' ').trim().split(/\s+/), b = start.split(' ');
  let n = 0; while (n < b.length && a[n] == b[n]) n++; return n;
};
export const LINES = OPS.flatMap(o => o.lines.map(l => ({
  ...l, op: o, steps: parse(l.m), badSteps: l.bad && parse(l.bad), skip: sharedMoves(l.m, o.start),
})));
export const byId = Object.fromEntries(LINES.map(l => [l.id, l]));
export const linesOf = o => LINES.filter(l => l.op == o);

// ---- grading, based on win probability lost
export const win = cp => 100 / (1 + Math.exp(-0.00368 * Math.max(-1500, Math.min(1500, cp))));
const gradeOf = loss => loss <= 1.2 ? 'best' : loss <= 4.6 ? 'good' : loss <= 9 ? 'inacc' : loss <= 18 ? 'mist' : 'blun';
export const rate = (best, cp) => gradeOf(win(best) - win(cp));
export const isFine = g => g == 'best' || g == 'good';
// Precomputed engine moves for a position; cp is from the side to move
export const info = fen => EV[fen.split(' ').slice(0, 4).join(' ')]?.map(s => {
  const [uci, cp, pv] = s.split(','); return { uci, cp: +cp, pv: pv ? pv.split(' ') : [] };
}) || [];
export function cpAt(fen, fallback = 0) { // from White's side
  const i = info(fen);
  if (i.length) return (fen.split(' ')[1] == 'w' ? 1 : -1) * i[0].cp;
  const c = new Chess(fen);
  return c.isCheckmate() ? (c.turn() == 'w' ? -10000 : 10000) : fallback;
}
export function gradeStep(st) {
  const i = info(st.before); if (!i.length) return 'good';
  const m = i.find(x => x.uci == st.uci);
  return rate(i[0].cp, m ? m.cp : (st.before.split(' ')[1] == 'w' ? 1 : -1) * cpAt(st.after));
}
export const mineGrade = st => { const g = gradeStep(st); return isFine(g) ? g : 'book'; };
export function evalWords(cp, side) {
  const v = side == 'w' ? cp : -cp, a = Math.abs(v);
  const n = a > 9000 ? 'mate' : (v > 0 ? '+' : v < 0 ? '−' : '') + (a / 100).toFixed(1);
  const w = a < 40 ? 'Equal' : a < 120 ? (v > 0 ? 'Slightly better' : 'Slightly worse')
    : a < 300 ? (v > 0 ? 'Better for you' : 'Worse for you') : v > 0 ? 'Winning' : 'Losing';
  return `${w} ${n}`;
}
export function sanOf(fen, u) {
  try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }); } catch { return null; }
}

// ---- progress, kept only on this device
const KEY = 'opening-trainer-v1', DAY = 864e5, GAP = [0, 1, 3, 7, 14, 30];
const good = p => p && ['n', 's', 't', 'due'].every(k => Number.isFinite(p[k]));
let store = { lines: {}, days: {}, level: '1' };
function absorb(d) {
  for (const [id, p] of Object.entries(d?.lines || {}))
    if (byId[id] && good(p) && !(store.lines[id]?.t >= p.t)) store.lines[id] = { n: p.n, s: p.s, t: p.t, due: p.due };
  for (const [day, n] of Object.entries(d?.days || {}))
    if (/^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(n)) store.days[day] = Math.max(store.days[day] || 0, n);
  if (['0', '1', '2'].includes(d?.level)) store.level = d.level;
}
try { absorb(JSON.parse(localStorage.getItem(KEY))); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; } };
export const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const progress = {
  of: l => store.lines[l.id],
  stage: l => Math.min(store.lines[l.id]?.s || 0, 3),
  isDue: l => !!store.lines[l.id] && store.lines[l.id].due <= Date.now(),
  due: () => LINES.filter(progress.isDue).sort((a, b) => store.lines[a.id].due - store.lines[b.id].due),
  mastered: ls => ls.filter(l => progress.stage(l) >= 3).length,
  fresh: () => LINES.filter(l => !store.lines[l.id]),
  day: d => store.days[dayKey(d)] || 0,
  streak() {
    const d = new Date(); let n = 0;
    if (!progress.day(d)) d.setDate(d.getDate() - 1);
    while (progress.day(d)) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  record(l, clean) {
    const p = store.lines[l.id] || { n: 0, s: 0 }, now = Date.now();
    p.n++; p.s = clean ? p.s + 1 : 0; p.t = now;
    p.due = clean ? now + GAP[Math.min(p.s, 5)] * DAY : now + 6e5;
    store.lines[l.id] = p;
    const k = dayKey(new Date()); store.days[k] = (store.days[k] || 0) + 1;
    save();
  },
  get level() { return store.level; },
  set level(v) { store.level = v; save(); },
  export: () => JSON.stringify({ app: 'opening-trainer', ...store }),
  import(text) { const d = JSON.parse(text); if (d?.app != 'opening-trainer') throw new Error('not a backup'); absorb(d); if (!save()) throw new Error('storage'); },
};
// Prefers due lines, then lines you got wrong or never tried, weighted by how common they are
export function pickLine(pool) {
  const score = l => { const p = store.lines[l.id]; return (p ? (progress.isDue(l) ? 3 : .4) + (p.s == 0 ? 2 : 0) : 2) * l.freq; };
  let r = Math.random() * pool.reduce((a, l) => a + score(l), 0);
  for (const l of pool) if ((r -= score(l)) <= 0) return l;
  return pool[0];
}
