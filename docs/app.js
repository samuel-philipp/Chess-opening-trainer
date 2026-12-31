import { OPS, LINES, byId, linesOf, GRADES, TYPES, FREQ, PIECE, parse, info, win, rate, isFine, cpAt, gradeStep, mineGrade, evalWords, sanOf, progress, dayKey, pickLine } from './core.js';
import { mini, drawBoard, boardInput } from './board.js';
import { engine } from './engine.js';

const Chess = window.Chess;
const $ = s => document.querySelector(s);
const el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
const raw = h => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild; };
const ICON = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', restart: 'M4 5v5h5M4.6 10a8 8 0 1 1-.4 4',
  hint: 'M9.5 20h5M10 17h4c0-2.6 3-3.6 3-7.3A5 5 0 0 0 7 9.700c0 3.700 3 4.700 3 7.300z', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4',
  star: 'M12 4l2.400 5.200 5.600.700-4.100 3.900 1.100 5.600-5-2.800-5 2.800 1.100-5.600L4 9.900l5.600-.700z', learn: 'M4 5.500c3-1 5.500-.700 8 1 2.500-1.700 5-2 8-1v13c-3-1-5.500-.700-8 1-2.500-1.700-5-2-8-1zM12 6.500v13',
  play: 'M8 5.500v13l10.500-6.500z', chart: 'M5 20v-6M12 20V5M19 20v-9', shuffle: 'M4 7h3.500l9 10H20M4 17h3.500l2.500-2.800M14 9.800L16.500 7H20M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500',
};
const icon = n => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`);
const btn = (text, onclick, cls = '') => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, onclick });
const plural = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`;

// ---- navigation: hash routes, so the iOS edge swipe goes back
let depth = 0;
const go = (hash, replace) => {
  if (location.hash == hash) return route();
  if (replace) location.replace(hash); else { depth++; location.hash = hash; }
};
const back = parent => { if (depth > 0) { depth--; history.back(); } else go(parent, true); };
function route() {
  tick++; S.view = null;
  const [, a = '', b, c] = location.hash.split('/');
  if (a == 'o' && OPS.some(o => o.id == b)) return openingScreen(OPS.find(o => o.id == b));
  if (a == 'l' && byId[b]) return start(byId[b], ['learn', 'drill', 'watch'].includes(c) ? c : 'learn', null);
  if (a == 'review') return startSession('review');
  if (a == 'mix') return startSession('mix', b);
  if (a == 'play') return playScreen();
  if (a == 'game') return game.fen ? play(game.op, game.fen) : go('#/play', true);
  if (a == 'progress') return progressScreen();
  homeScreen();
}
function show(tab, ...kids) {
  S.on = false;
  $('#screen').className = 'scroll'; $('#screen').replaceChildren(...kids.flat().filter(Boolean)); $('#screen').scrollTop = 0;
  $('#tabbar').hidden = !tab;
  $('#tabbar').replaceChildren(...[['learn', 'Learn', '#/'], ['play', 'Play', '#/play'], ['chart', 'Progress', '#/progress']].map(([i, t, h]) => {
    const b = el('button', { type: 'button', onclick: () => { depth = 0; go(h, true); } }, icon(i), el('span', { textContent: t }));
    if (tab == t) b.setAttribute('aria-current', 'page');
    return b;
  }));
}
const topbar = (title, parent, right) => el('header', { className: 'topbar' },
  Object.assign(el('button', { type: 'button', className: 'iconbtn', onclick: () => back(parent) }, icon('back')), { ariaLabel: 'Back' }),
  el('div', { className: 'title' }, title), right || el('span', { className: 'iconbtn' }));
const meter = (v, max) => { const m = el('div', { className: 'meter' }, el('i')); m.firstChild.style.width = (max ? 100 * v / max : 0) + '%'; m.setAttribute('aria-hidden', 'true'); return m; };

// ---- Learn tab
function homeScreen() {
  const due = progress.due(), fresh = progress.fresh().sort((a, b) => (a.type != 'line') - (b.type != 'line') || b.freq - a.freq);
  let today;
  if (due.length) today = el('section', { className: 'today' }, el('p', { textContent: 'Today' }), el('h2', { textContent: `${plural(due.length, 'line')} to review` }),
    el('p', { textContent: 'Play them from memory before you forget them.' }), btn('Start review', () => go('#/review'), 'light'));
  else if (fresh.length) today = el('section', { className: 'today' }, el('p', { textContent: fresh.length == LINES.length ? 'Start here' : 'Next new line' }), el('h2', { textContent: fresh[0].op.name }),
    el('p', { textContent: fresh[0].name }), btn('Learn this line', () => go(`#/l/${fresh[0].id}/learn`), 'light'));
  else today = el('section', { className: 'today' }, el('p', { textContent: 'Today' }), el('h2', { textContent: 'All caught up' }),
    el('p', { textContent: 'Nothing is due. Test yourself with a mix.' }), btn('Mixed practice', () => go('#/mix/all'), 'light'));
  show('Learn', el('h1', { textContent: 'Openings' }), installHint(), today,
    el('ul', { className: 'cards' }, OPS.map(o => {
      const ls = linesOf(o), n = progress.mastered(ls), v = ls.filter(l => l.type == 'line').length;
      return el('li', {}, el('button', { type: 'button', className: 'card', onclick: () => go('#/o/' + o.id) }, raw(mini(parse(o.start).at(-1).after, o.side)),
        el('div', {}, el('b', { textContent: o.name }), el('span', { textContent: `${o.side == 'w' ? 'White' : 'Black'} · ${v} variations · ${ls.length - v} traps` }), meter(n, ls.length), el('span', { textContent: `${n} of ${ls.length} mastered` }))));
    })),
    el('button', { type: 'button', className: 'rowbtn', onclick: () => go('#/mix/all') }, icon('shuffle'), el('div', {}, el('b', { textContent: 'Mix all openings' }), el('span', { textContent: 'Recognise the variation yourself' })), icon('next')));
}
let section = 'line';
function openingScreen(o) {
  const ls = linesOf(o);
  const row = l => {
    const p = progress.of(l), s = progress.stage(l), dots = el('span', { className: 'dots' }, [1, 2, 3].map(n => el('i', { className: s >= n ? 'on' : '' })));
    dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', `${s} of 3 flawless runs`);
    const b = el('button', { type: 'button', className: 'row', onclick: () => go(`#/l/${l.id}/${p ? 'drill' : 'learn'}`) },
      el('div', {}, el('b', { textContent: l.name }), el('span', { textContent: FREQ[l.freq] + (progress.isDue(l) ? ' · Review due' : p ? '' : ' · New') })), dots);
    b.dataset.id = l.id; return el('li', {}, b);
  };
  const group = t => el('ul', { className: 'rows' }, ls.filter(l => l.type == t).sort((a, b) => b.freq - a.freq).map(row));
  const body = el('div'), seg = el('div', { className: 'seg' });
  const fill = () => {
    seg.replaceChildren(...[['line', 'Variations'], ['trap', 'Traps']].map(([k, t]) => {
      const b = el('button', { type: 'button', textContent: `${t} ${ls.filter(l => (l.type == 'line') == (k == 'line')).length}`, onclick: () => { section = k; fill(); } });
      b.setAttribute('aria-pressed', section == k); return b;
    }));
    body.replaceChildren(...(section == 'line'
      ? [group('line'), el('h3', { textContent: 'When theory runs out' }), el('ul', { className: 'plan' }, o.plan.map(t => el('li', { textContent: t })))]
      : [el('h3', { textContent: 'Traps you set' }), group('set'), el('h3', { textContent: 'Traps to avoid' }), group('avoid')]));
  };
  fill();
  show(null, topbar(null, '#/'), el('div', { className: 'hero' }, raw(mini(parse(o.start).at(-1).after, o.side)),
    el('div', {}, el('h1', { textContent: o.name }), el('p', { className: 'dim', textContent: `You play ${o.side == 'w' ? 'White' : 'Black'}` }))),
    el('p', { textContent: o.idea }), el('div', { className: 'pair' }, btn('Practice', () => go('#/mix/' + o.id), 'main'), btn('Play vs computer', () => newGame(o, parse(o.start).at(-1).after))), seg, body);
}

// ---- board screen, shared by lessons and games
const S = { on: false, mode: 'learn', side: 'w', g: new Chess(), hist: [], arrows: [], view: null, coach: {} };
let tick = 0;
const later = (f, ms) => { const t = tick; setTimeout(() => t == tick && f(), ms); };
function boardScreen(title, sub, parent, seg) {
  const board = el('div', { id: 'board' }), arrows = raw('<svg id="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg>');
  show(null);
  $('#screen').className = 'boardscreen';
  $('#screen').append(...[topbar([el('b', { id: 'ltitle', textContent: title }), el('span', { id: 'lsub', textContent: sub })], parent), el('div', { className: 'meter slim' }, el('i', { id: 'lessonbar' })), seg,
    Object.assign(el('section', { id: 'fb' }), { ariaLive: 'polite' }),
    el('div', { className: 'under' }, el('span', { id: 'turn' }), el('span', { id: 'evaltext' })),
    el('div', { id: 'bar' }, el('i')), el('div', { id: 'wrap' }, board, arrows), el('div', { id: 'moves' }), el('footer', { id: 'actions' })].filter(Boolean));
  S.on = true;
  boardInput(board, {
    canDrag: s => canMove() && S.g.get(s)?.color == S.side,
    onTap: tap,
    onLift: s => { S.sel = s; draw(); },
    onDrop: (a, b) => { S.sel = null; if (b && b != a && canMove() && isLegal(a, b)) tryMove(a, b, true); else draw(); },
  });
}
const isLegal = (a, b) => S.g.moves({ square: a, verbose: true }).some(m => m.to == b);
const canMove = () => !S.lock && !S.view && S.g.turn() == S.side && (S.mode == 'play' || S.mode != 'watch' && S.ply < S.line.steps.length);
function tap(s) {
  if (S.view) { S.view = null; draw(); return; }
  if (!canMove()) return;
  if (S.sel && S.sel != s && isLegal(S.sel, s)) { const a = S.sel; S.sel = null; tryMove(a, s); return; }
  S.sel = S.g.get(s)?.color == S.side && S.sel != s ? s : null; draw();
}
function draw(anim) {
  if (!S.on) return;
  const v = S.view, h = v != null && S.hist[v], fen = v == -1 ? S.first : h ? h.fen : S.g.fen(), c = new Chess(fen), live = v == null;
  drawBoard($('#board'), $('#arrows'), {
    fen, side: S.side, last: live ? S.last : h?.last, sel: live && S.sel, hintSq: live && S.hintSq,
    mark: live ? S.mark : h?.g && { sq: h.last.slice(2, 4), g: h.g }, arrows: live ? S.arrows : [],
  }, anim);
  const cp = live ? S.cp ?? 0 : h ? h.cp ?? 0 : 20;
  $('#bar').className = S.side; $('#bar i').style.width = (S.side == 'w' ? win(cp) : 100 - win(cp)) + '%';
  $('#evaltext').textContent = evalWords(cp, S.side);
  $('#turn').textContent = !live ? 'Earlier position' : c.isCheckmate() ? 'Checkmate' : c.isDraw() ? 'Draw' : S.mode == 'watch' ? 'Step through the line' : c.turn() == S.side ? 'Your move' : 'Opponent to move';
  $('#lessonbar').style.width = S.mode == 'play' ? 0 : 100 * S.ply / steps().length + '%';
  document.querySelectorAll('#moves button').forEach((b, i) => b.classList.toggle('cur', i == (live ? S.hist.length - 1 : v)));
  $('#moves .cur')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  renderCoach();
}
function fb(g, head, text, sub) { S.coach = { g, head, text, sub }; renderCoach(); }
function renderCoach() {
  const f = $('#fb'); if (!f) return;
  const h = S.view != null && S.hist[S.view];
  const c = S.view != null ? { g: h?.g, head: h ? h.san : 'Start', text: h?.note, sub: 'Tap the board to return.' } : S.coach;
  const key = JSON.stringify(c); if (f.dataset.key == key) return; f.dataset.key = key;
  f.className = c.g ? 'on g-' + c.g : '';
  f.replaceChildren(el('div', { className: 'head' }, c.g && el('span', { className: 'badge', textContent: GRADES[c.g][0] }), el('b', { textContent: c.head || '' })),
    ...[c.text && el('p', { textContent: c.text }), c.sub && el('p', { className: 'dim', textContent: c.sub })].filter(Boolean));
  f.scrollTop = 0;
}
function moves() {
  const m = $('#moves'); if (!m) return; const off = S.mode == 'play' ? S.off : 0;
  m.replaceChildren(...S.hist.flatMap((h, i) => {
    const k = i + off, b = el('button', { type: 'button', className: h.g ? 'g-' + h.g : '', textContent: h.san, onclick: () => look(i) });
    return [k % 2 == 0 ? el('span', { textContent: k / 2 + 1 + '.' }) : i == 0 ? el('span', { textContent: (k - 1) / 2 + 1 + '…' }) : null, b].filter(Boolean);
  }));
}
function look(i) { S.sel = null; S.view = i >= S.hist.length - 1 ? null : Math.max(-1, i); draw(); }
const stepView = d => look((S.view ?? S.hist.length - 1) + d);
// Bottom action bar: tools while you play, one clear next step when something needs a decision
const tool = (i, text, onclick) => el('button', { type: 'button', className: 'tool', onclick }, icon(i), el('span', { textContent: text }));
const actions = (...kids) => { const a = $('#actions'); a.className = kids[0].classList.contains('tool') ? 'tools' : 'choices'; a.replaceChildren(...kids); };
function lessonTools() {
  actions(tool('back', 'Back', () => stepView(-1)), tool('next', 'Forward', () => stepView(1)), tool('restart', 'Restart', restart), ...(S.mode == 'drill' ? [tool('hint', 'Hint', hint)] : []));
}

// ---- lessons
const steps = () => S.bad ? S.line.badSteps : S.line.steps;
const restart = () => start(S.line, S.mode, S.session);
function start(line, mode, session) {
  tick++;
  const first = new Chess().fen(), hidden = session?.kind == 'mix';
  Object.assign(S, { line, mode, session, side: line.op.side, g: new Chess(), first, ply: 0, view: null, hist: [], errs: 0, ok: 0, clean: 0, sel: null, lock: false, tries: 0, hints: 0, hintSq: null, mark: null, arrows: [], last: null, cp: 20, finished: false, coach: {}, bad: mode == 'watch' && !!line.badSteps });
  const seg = session ? null : el('div', { className: 'seg' }, [['learn', 'Learn'], ['drill', 'Practice'], ['watch', line.bad ? 'Show trap' : 'Watch']].map(([k, t]) => {
    const b = el('button', { type: 'button', textContent: t, onclick: () => go(`#/l/${line.id}/${k}`, true) }); b.setAttribute('aria-pressed', mode == k); return b;
  }));
  boardScreen(hidden ? 'Mixed practice' : line.name, session?.kind == 'review' ? `Review · ${session.total - session.queue.length} of ${session.total}` : hidden ? line.op.name : `${line.op.name} · ${TYPES[line.type]}`, session ? '#/' : '#/o/' + line.op.id, seg);
  if (mode == 'watch') return watchTo(Math.min(line.skip, steps().length));
  // The moves every line of the opening shares are played for you, except in the very first lesson
  if (mode == 'drill' || line.id != line.op.lines[0].id) while (S.ply < line.skip) advance(true);
  lessonTools(); moves(); draw(); prompt();
}
function startSession(kind, scope) {
  if (kind == 'review') {
    const queue = progress.due(); if (!queue.length) return go('#/', true);
    const s = { kind, queue, total: queue.length }; return start(s.queue.shift(), 'drill', s);
  }
  const pool = LINES.filter(l => scope == 'all' || l.op.id == scope); if (!pool.length) return go('#/', true);
  start(pickLine(pool), 'drill', { kind, pool });
}
function next() {
  const s = S.session;
  if (s?.kind == 'review') return s.queue.length ? start(s.queue.shift(), 'drill', s) : back('#/');
  if (s) return start(pickLine(s.pool.filter(l => l != S.line)), 'drill', s);
  const all = linesOf(S.line.op); go(`#/l/${all[(all.indexOf(S.line) + 1) % all.length].id}/${S.mode == 'watch' ? 'learn' : S.mode}`, true);
}
function advance(quiet, grade) {
  const st = steps()[S.ply]; S.g.move(st.san); S.view = null; S.last = st.uci; S.cp = cpAt(st.after, S.cp);
  S.hist.push({ san: st.san, fen: st.after, last: st.uci, g: grade, cp: S.cp, note: st.note }); S.ply++;
  S.arrows = []; S.mark = grade ? { sq: st.uci.slice(2, 4), g: grade } : null; S.hintSq = null;
  if (!quiet) { moves(); draw(true); }
}
function prompt() {
  const st = steps()[S.ply]; if (!st) return finish();
  if (st.color == S.side) return ask();
  S.lock = true;
  later(() => {
    const g = gradeStep(st), bad = g == 'mist' || g == 'blun';
    advance(false, bad ? g : null); S.lock = false;
    if (st.note || bad) fb(null, 'Opponent plays ' + st.san, st.note || 'Your opponent made a mistake. Punish it.', st.note && bad ? 'That was a mistake. Find the punishment.' : '');
    else fb(null, 'Your move', 'What is the best move here?');
    ask();
  }, S.hist.length ? 750 : 350);
}
function ask() {
  const st = steps()[S.ply]; if (!st) return finish(); if (st.color != S.side) return prompt();
  S.tries = 0; S.hints = 0;
  if (S.mode == 'learn') {
    S.arrows = [[st.uci, 'next']]; draw(); const p = S.hist.at(-1);
    fb(null, 'Play ' + st.san, st.note || 'Follow the blue arrow.', p?.note && steps()[S.ply - 1].color != S.side ? `${p.san}: ${p.note}` : '');
  } else if (!S.coach.head) fb(null, 'Your move', 'What is the best move here?');
}
function tryMove(a, b, dropped) {
  if (S.mode == 'play') return playMove(a, b, dropped);
  const st = steps()[S.ply], t = new Chess(S.g.fen()), mv = t.move({ from: a, to: b, promotion: 'q' }), uci = mv.from + mv.to + (mv.promotion || ''), i = info(st.before), best = i[0];
  if (uci == st.uci) {
    const g = mineGrade(st); if (!S.tries && !S.hints) S.clean++; S.ok++;
    advance(true, g); moves(); draw(!dropped);
    const top = best && best.uci != st.uci && g != 'best' ? sanOf(st.before, best.uci) : null;
    if (S.mode == 'drill') fb(g, `${GRADES[g][1]}: ${st.san}`, st.note || '', top ? `Stockfish also likes ${top.san} here. The difference is small.` : '');
    S.lock = true; later(() => { S.lock = false; prompt(); }, S.mode == 'drill' ? 900 : 450); return;
  }
  const me = i.find(x => x.uci == uci), g = t.isCheckmate() ? 'best' : me ? rate(best.cp, me.cp) : 'good', fine = isFine(g);
  if (!fine) { S.errs++; S.tries++; }
  S.lock = true; S.last = uci; S.g = t; S.mark = { sq: b, g }; S.hintSq = null; if (me) S.cp = (S.side == 'w' ? 1 : -1) * me.cp;
  const rep = !fine && me?.pv[0] && sanOf(t.fen(), me.pv[0]); S.arrows = rep ? [[me.pv[0], 'bad']] : [];
  let why = rep ? `The reply is ${rep.san}` + (rep.san.includes('#') ? ', and it is mate.' : rep.captured ? `, taking the ${PIECE[rep.captured]}.` : rep.san.includes('+') ? ', with check.' : '.') : '';
  if (!fine && S.line.badSteps?.[S.ply]?.uci == uci && S.line.badSteps[S.ply].before == st.before) why = 'You walked into the trap. ' + S.line.sum;
  const loss = me ? best.cp - me.cp : 0, cost = !fine && me ? (loss > 5000 ? 'Compared with the best move, this decides the game.' : `Costs about ${(loss / 100).toFixed(1)} pawns.`) : '';
  fb(g, fine ? 'Good move, but not this line' : `${GRADES[g][1]}: ${mv.san}`, fine ? `${mv.san} is playable. Look for the repertoire move in this variation.` : why, cost);
  draw(!dropped);
  actions(btn('Try again', () => {
    tick++; S.g = new Chess(st.before); const h = S.hist.at(-1); S.last = h?.last || null; S.mark = null; S.cp = h ? h.cp : 20; S.view = null;
    const reveal = S.tries >= 2; S.arrows = S.mode == 'learn' ? [[st.uci, 'next']] : reveal ? [[st.uci, 'best']] : []; if (reveal) S.hints = 2; S.lock = false;
    fb(null, S.mode == 'learn' ? 'Play ' + st.san : reveal ? 'Hint: ' + st.san : 'Your move', S.mode == 'learn' || reveal ? st.note || 'Follow the arrow.' : 'Check what your opponent attacks, then think about your plan.');
    lessonTools(); draw();
  }, 'main'));
}
function hint() {
  const st = steps()[S.ply]; if (!st || S.lock || S.view != null || st.color != S.side) return;
  if (++S.hints == 1) { S.hintSq = st.uci.slice(0, 2); fb(null, 'Move this piece', 'Where is its best square?'); }
  else { S.arrows = [[st.uci, 'best']]; fb(null, 'The move is ' + st.san, st.note || ''); }
  draw();
}
function finish() {
  if (S.finished) return; S.finished = true; S.lock = true;
  const drill = S.mode == 'drill', clean = drill && S.clean == S.ok && !S.errs, s = S.session, onward = [btn('Play on', () => newGame(S.line.op, S.g.fen()))];
  if (drill) progress.record(S.line, clean);
  if (s?.kind == 'mix') $('#ltitle').textContent = S.line.name;
  fb(drill ? (clean ? 'best' : 'good') : null, drill ? (clean ? 'Flawless' : `${S.clean} of ${S.ok} on the first try`) : 'Line complete', S.line.sum || 'You have your setup. From here, follow the plans of the opening.');
  if (drill) actions(btn('Repeat', restart), ...onward, btn(s?.kind == 'review' && !s.queue.length ? 'Finish' : 'Next line', next, 'main'));
  else actions(...onward, btn('Practice from memory', () => go(`#/l/${S.line.id}/drill`, true), 'main'));
}
function watchTo(n) {
  const st = steps(); n = Math.max(0, Math.min(st.length, n)); const forward = n > S.ply;
  Object.assign(S, { ply: 0, g: new Chess(), hist: [], last: null, cp: 20, mark: null, view: null, arrows: [] });
  let g = null;
  for (let i = 0; i < n; i++) {
    g = i < S.line.skip - 1 ? null : gradeStep(st[i]);
    if (st[i].color != S.side) { if (isFine(g)) g = null; } else if (g && !S.bad) g = mineGrade(st[i]);
    advance(true, g);
  }
  const x = st[n - 1], end = n == st.length;
  fb(g, x ? x.san : 'Starting position', x ? x.note || '' : 'Step through the moves.', end ? S.line.sum : '');
  moves(); draw(forward);
  const prev = btn('Previous', () => watchTo(S.ply - 1)); prev.disabled = !n;
  actions(prev, end ? btn('Practice', () => go(`#/l/${S.line.id}/drill`, true), 'main') : btn('Next', () => watchTo(S.ply + 1), 'main'));
}
addEventListener('keydown', e => { if (!S.on || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const d = e.key == 'ArrowRight' ? 1 : -1; if (S.mode == 'watch') watchTo(S.ply + d); else stepView(d); });

// ---- Play tab: free games, every move reviewed by Stockfish
const game = { op: OPS[0], fen: null };
const LEVELS = [['0', 'Beginner'], ['1', 'Around 700'], ['2', 'Strong']];
function newGame(op, fen) { Object.assign(game, { op, fen }); go('#/game'); }
function playScreen() {
  const options = (name, list, cur, set) => el('fieldset', { className: 'options' }, el('legend', { textContent: name }), list.map(([v, t, sub]) => {
    const i = el('input', { type: 'radio', name, value: v, checked: v == cur, onchange: () => set(v) });
    return el('label', {}, i, el('span', { textContent: t }), sub && el('small', { textContent: sub }));
  }));
  show('Play', el('h1', { textContent: 'Play' }), el('p', { className: 'dim', textContent: 'Start from one of your openings. Stockfish reviews every move you make.' }),
    options('Opening', OPS.map(o => [o.id, o.name, o.side == 'w' ? 'White' : 'Black']), game.op.id, v => game.op = OPS.find(o => o.id == v)),
    options('Opponent', LEVELS, progress.level, v => progress.level = v),
    btn('Start game', () => newGame(game.op, parse(game.op.start).at(-1).after), 'main wide'));
}
const gameTools = () => actions(tool('back', 'Back', () => stepView(-1)), tool('next', 'Forward', () => stepView(1)), tool('undo', 'Take back', takeback), tool('star', 'Best move', bestMove));
async function play(op, fen) {
  tick++; const run = tick, f = fen.split(' ');
  Object.assign(S, { line: null, session: null, mode: 'play', side: op.side, g: new Chess(fen), first: fen, view: null, mark: null, arrows: [], hist: [], sel: null, hintSq: null, lock: true, last: null, cp: cpAt(fen, 0), an: null, off: (f[5] - 1) * 2 + (f[1] == 'b' ? 1 : 0), coach: {} });
  boardScreen(op.name, 'Opponent: ' + LEVELS.find(l => l[0] == progress.level)[1], '#/play'); gameTools(); fb(null, 'Loading engine…', ''); draw();
  try { await engine(); } catch (e) { console.error('engine', e); if (run == tick) { fb('mist', 'The engine did not start', 'Lessons and traps still work, because their evaluations are built in.'); actions(btn('Try again', () => play(op, fen), 'main')); } return; }
  if (run != tick) return; fb(null, S.g.turn() == S.side ? 'Your move' : 'Opponent to move', 'Follow the plans of the opening.'); turn(run);
}
async function turn(run) {
  const e = await engine(); if (run != tick || over()) return;
  if (S.g.turn() != S.side) {
    S.lock = true; const lv = +progress.level, c = await e.go(S.g.fen(), lv == 2 ? 1 : 8, lv == 2 ? 13 : 7); if (run != tick) return;
    // Weaker levels pick among the top moves at random; worse moves get less likely
    const T = [170, 75, 1][lv], w = c.map(x => Math.exp((x.cp - c[0].cp) / T)); let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0; while (k < w.length - 1 && (r -= w[k]) > 0) k++;
    const u = c[k].pv[0], m = S.g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
    Object.assign(S, { last: u, mark: null, arrows: [], view: null }); S.hist.push({ san: m.san, fen: S.g.fen(), last: u, cp: S.cp }); moves(); draw(true); if (over()) return;
  }
  S.an = null; S.lock = false; draw();
  const fen = S.g.fen(), a = await e.go(fen, 1, 14); if (run != tick || S.g.fen() != fen) return;
  S.an = { fen, ...a[0] }; S.cp = (S.side == 'w' ? 1 : -1) * a[0].cp; if (S.hist.length) S.hist.at(-1).cp = S.cp; if (S.view == null && !S.sel) draw();
}
async function playMove(a, b, dropped) {
  const run = tick, before = S.g.fen(), m = S.g.move({ from: a, to: b, promotion: 'q' }), u = m.from + m.to + (m.promotion || ''), h = { san: m.san, fen: S.g.fen(), last: u, cp: S.cp };
  Object.assign(S, { lock: true, last: u, mark: null, arrows: [] }); S.hist.push(h); moves(); fb(null, m.san, 'Reviewing…'); draw(!dropped);
  const e = await engine(), an = S.an?.fen == before ? S.an : (await e.go(before, 1, 14))[0]; let cp, rep;
  if (S.g.isCheckmate()) cp = 10000; else if (S.g.isGameOver()) cp = 0; else { const x = (await e.go(h.fen, 1, 13))[0]; cp = -x.cp; rep = x.pv[0]; }
  if (run != tick) return;
  const g = an.pv[0] == u ? 'best' : rate(an.cp, Math.min(cp, an.cp)), bad = !isFine(g), bm = sanOf(before, an.pv[0]), rs = rep && sanOf(h.fen, rep);
  h.g = g; h.cp = S.cp = (S.side == 'w' ? 1 : -1) * cp; S.mark = { sq: b, g }; if (bad) S.arrows = [[an.pv[0], 'best'], ...(rep ? [[rep, 'bad']] : [])];
  fb(g, `${GRADES[g][1]}: ${m.san}`, bad ? `Better was ${bm.san} (green arrow).` + (rs ? ` Now ${rs.san} is coming (red arrow).` : '') : ''); moves(); draw();
  if (over()) return; const on = () => { if (run == tick) turn(run); };
  if (bad) actions(btn('Play on', () => { gameTools(); on(); }), btn('Take back', takeback, 'main')); else later(on, 500);
}
function over() {
  if (!S.g.isGameOver()) return false; S.lock = true; const mate = S.g.isCheckmate(), won = S.g.turn() != S.side;
  fb(mate ? (won ? 'best' : 'mist') : null, mate ? (won ? 'Checkmate, you won' : 'You were checkmated') : 'Draw', mate && !won ? 'Take back and find where it went wrong.' : ''); draw();
  actions(btn('Take back', takeback), btn('New game', () => play(game.op, parse(game.op.start).at(-1).after), 'main')); return true;
}
function takeback() {
  let n = S.hist.length - 1; while (n >= 0 && (n ? S.hist[n - 1].fen : S.first).split(' ')[1] != S.side) n--; if (n < 0) return;
  tick++; S.hist.length = n; const h = S.hist.at(-1);
  Object.assign(S, { g: new Chess(h ? h.fen : S.first), last: h?.last || null, cp: h?.cp ?? S.cp, mark: null, arrows: [], view: null, sel: null, lock: false });
  gameTools(); moves(); fb(null, 'Your move', 'Try something else.'); draw(); turn(tick);
}
async function bestMove() {
  if (S.lock || S.view != null) return; const run = tick, f = S.g.fen(), a = S.an?.fen == f ? S.an : (await (await engine()).go(f, 1, 14))[0]; if (run != tick || S.g.fen() != f) return;
  S.arrows = [[a.pv[0], 'best']]; fb(null, 'Best is ' + sanOf(f, a.pv[0]).san, 'Try to work out why.'); draw();
}

// ---- Progress tab
function progressScreen() {
  const now = new Date(), monday = new Date(now); monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
  const week = [...'MTWTFSS'].map((d, i) => { const x = new Date(monday); x.setDate(monday.getDate() + i); const n = progress.day(x); return el('div', { className: (n ? 'on' : '') + (dayKey(x) == dayKey(now) ? ' now' : '') }, el('i', { textContent: n || '' }), el('span', { textContent: d })); });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return; try { progress.import(await f.text()); progressScreen(); toast('Progress restored'); } catch { toast('That file is not a valid backup'); } } });
  const streak = progress.streak();
  show('Progress', el('h1', { textContent: 'Progress' }),
    el('div', { className: 'stats' }, [[progress.mastered(LINES), `of ${LINES.length} mastered`], [streak, streak == 1 ? 'day in a row' : 'days in a row'], [progress.due().length, 'due for review']].map(([n, t]) => el('div', {}, el('b', { textContent: n }), el('span', { textContent: t })))),
    el('h3', { textContent: 'Lines practised this week' }), el('div', { className: 'week' }, week),
    el('h3', { textContent: 'By opening' }), el('ul', { className: 'rows' }, OPS.map(o => { const ls = linesOf(o), n = progress.mastered(ls); return el('li', { className: 'prow' }, el('b', { textContent: o.name }), el('span', { textContent: `${n} / ${ls.length}` }), meter(n, ls.length)); })),
    el('p', { className: 'dim small', textContent: 'A line is mastered after three flawless runs in a row.' }),
    el('h3', { textContent: 'On this device' }), el('p', { id: 'offline', className: 'dim' }),
    el('p', { className: 'dim', textContent: 'Progress is stored only on this phone. Save a backup before you delete the app.' }),
    el('div', { className: 'pair' }, btn('Save backup', backup), btn('Restore backup', () => file.click())), file,
    raw(`<p class="dim small credits">Evaluations: Stockfish 17.1. Line frequency is an estimate. Pieces: <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard" target="_blank" rel="noopener">Cburnett and Rfc1394, CC BY-SA 3.0</a>. Engine: <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js, GPL-3.0</a>. Font: Geist, OFL.</p>`));
  showOffline();
}
async function backup() {
  const name = `opening-trainer-${dayKey(new Date())}.json`, f = new File([progress.export()], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name != 'AbortError') toast('Could not save the backup'); } return; }
  const a = el('a', { href: URL.createObjectURL(f), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- install and offline
const installed = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
function installHint() {
  if (installed() || !isIOS) return null;
  return el('section', { className: 'install' }, el('b', { textContent: 'Install it on your iPhone' }), el('ol', {}, ['Tap Share in Safari. In the compact layout it is behind the ••• button.', 'Choose Add to Home Screen. If you see Open as Web App, keep it on.', 'Open the new icon once while online, so everything is saved for offline use.'].map(t => el('li', { textContent: t }))));
}
let offline = 'Saving for offline use…';
const showOffline = () => { const p = $('#offline'); if (p) p.textContent = offline; };
function toast(text, action, run) { const t = $('#toast'); t.replaceChildren(el('span', { textContent: text }), ...(action ? [btn(action, run)] : [])); t.hidden = false; clearTimeout(toast.t); if (!action) toast.t = setTimeout(() => t.hidden = true, 3500); }
async function setupOffline() {
  if (!('serviceWorker' in navigator)) { offline = 'Offline use is not available in this browser.'; return showOffline(); }
  const had = !!navigator.serviceWorker.controller;
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const offer = w => toast('A new version is ready', 'Update', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('activate'); });
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing; w.addEventListener('statechange', () => {
        if (w.state == 'installed' && had) offer(w);
        if (w.state == 'redundant' && !reg.active) { offline = 'Saving for offline use failed. Reopen the app while online.'; showOffline(); }
      });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    await navigator.serviceWorker.ready; offline = 'Ready to use offline.'; showOffline();
    if (installed()) navigator.storage?.persist?.();
  } catch (e) { console.error('offline', e); offline = 'Saving for offline use failed. Reopen the app while online.'; showOffline(); }
}
addEventListener('hashchange', route);
addEventListener('popstate', () => { if (!location.hash || location.hash == '#/') depth = 0; });
route(); setupOffline();
