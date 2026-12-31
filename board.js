import { GRADES, PIECE } from './core.js';
const Chess = window.Chess, FILES = 'abcdefgh';
const centre = (s, side) => { const f = FILES.indexOf(s[0]), r = +s[1] - 1; return side == 'w' ? [f + .5, 7.5 - r] : [7.5 - f, r + .5]; };
const squares = side => Array.from({ length: 64 }, (_, i) => { const r = i >> 3, f = i & 7; return side == 'w' ? FILES[f] + (8 - r) : FILES[7 - f] + (r + 1); });

// Small static board for list thumbnails
export function mini(fen, side) {
  const c = new Chess(fen); let s = '';
  squares(side).forEach((q, i) => {
    const x = (i & 7) * 40, y = (i >> 3) * 40, p = c.get(q);
    if ((i + (i >> 3)) % 2) s += `<rect class="d" x="${x}" y="${y}" width="40" height="40"/>`;
    if (p) s += `<use href="#p-${p.color + p.type}" transform="translate(${x} ${y})"/>`;
  });
  return `<svg class="mini" viewBox="0 0 320 320" aria-hidden="true"><rect class="l" width="320" height="320"/>${s}</svg>`;
}

export function drawBoard(board, arrows, o, anim) {
  const c = new Chess(o.fen), legal = o.sel ? c.moves({ square: o.sel, verbose: true }) : [];
  const focused = board.contains(document.activeElement) && document.activeElement.dataset.s;
  board.replaceChildren(...squares(o.side).map((s, i) => {
    const p = c.get(s), b = document.createElement('button'), cl = ['sq'];
    b.type = 'button'; b.dataset.s = s;
    b.setAttribute('aria-label', s + (p ? `, ${p.color == 'w' ? 'white' : 'black'} ${PIECE[p.type]}` : ''));
    if ((i + (i >> 3)) % 2) cl.push('d');
    if (o.last && (o.last.slice(0, 2) == s || o.last.slice(2, 4) == s)) cl.push('last');
    if (o.sel == s) cl.push('sel');
    if (o.hintSq == s) cl.push('hint');
    if (legal.some(m => m.to == s)) cl.push('to', ...(p ? ['cap'] : []));
    let h = p ? `<svg viewBox="0 0 40 40"><use href="#p-${p.color + p.type}"/></svg>` : '';
    if (i % 8 == 0) h += `<small class="r">${s[1]}</small>`;
    if (i > 55) h += `<small class="f">${s[0]}</small>`;
    if (o.mark?.sq == s) { cl.push('gr', 'g-' + o.mark.g); h += `<span class="badge">${GRADES[o.mark.g][0]}</span>`; }
    b.className = cl.join(' '); b.innerHTML = h;
    return b;
  }));
  if (focused) board.querySelector(`[data-s=${focused}]`)?.focus({ preventScroll: true });
  if (anim && o.last && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const a = centre(o.last.slice(0, 2), o.side), b = centre(o.last.slice(2, 4), o.side), g = board.querySelector(`[data-s=${o.last.slice(2, 4)}]>svg`);
    if (g) {
      const sq = g.parentNode; sq.style.zIndex = 5;
      g.animate([{ transform: `translate(${(a[0] - b[0]) * 106.4}%,${(a[1] - b[1]) * 106.4}%)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.3,1)' })
        .onfinish = () => sq.style.zIndex = '';
    }
  }
  arrows.innerHTML = (o.arrows || []).map(([u, col]) => {
    const [x1, y1] = centre(u.slice(0, 2), o.side), [x2, y2] = centre(u.slice(2, 4), o.side), d = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / d, uy = (y2 - y1) / d, hx = x2 - ux * .38, hy = y2 - uy * .38;
    return `<g class="a-${col}"><line x1="${x1 + ux * .25}" y1="${y1 + uy * .25}" x2="${hx}" y2="${hy}"/><polygon points="${x2},${y2} ${hx - uy * .24},${hy + ux * .24} ${hx + uy * .24},${hy - ux * .24}"/></g>`;
  }).join('');
}

// Tap-tap and drag. canDrag(sq), onTap(sq), onLift(sq), onDrop(from, to|null)
export function boardInput(board, { canDrag, onTap, onLift, onDrop }) {
  let d = null, swallow = false;
  const at = e => document.elementsFromPoint(e.clientX, e.clientY).find(x => x.dataset?.s && board.contains(x))?.dataset.s;
  board.addEventListener('click', e => { if (swallow) { swallow = false; return; } const s = e.target.closest('.sq')?.dataset.s; if (s) onTap(s); });
  board.addEventListener('pointerdown', e => {
    swallow = false; const s = at(e);
    if (d || e.button || !s || !canDrag(s)) return;
    d = { s, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType == 'touch' };
  });
  addEventListener('pointermove', e => {
    if (!d || e.pointerId != d.id) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.on = true; onLift(d.s);
      d.el = board.querySelector(`[data-s=${d.s}]>svg`);
      if (d.el) { d.el.parentNode.style.zIndex = 6; const r = d.el.getBoundingClientRect(); d.ox = r.x + r.width / 2; d.oy = r.y + r.height / 2; }
    }
    // On touch the piece floats above the finger so the finger doesn't hide it
    if (d.el) d.el.style.transform = `translate(${e.clientX - d.ox}px,${e.clientY - d.oy - (d.touch ? 34 : 0)}px) scale(${d.touch ? 1.7 : 1.15})`;
    const o = at(e); board.querySelector('.over')?.classList.remove('over');
    if (o) board.querySelector(`[data-s=${o}]`).classList.add('over');
  });
  addEventListener('pointerup', e => {
    if (!d || e.pointerId != d.id) return;
    const q = d; d = null; if (!q.on) return;
    swallow = true; setTimeout(() => swallow = false, 60);
    onDrop(q.s, at(e) || null);
  });
  addEventListener('pointercancel', e => { if (d && e.pointerId == d.id) { const q = d; d = null; if (q.on) onDrop(q.s, null); } });
}
