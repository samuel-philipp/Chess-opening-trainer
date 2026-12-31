// Stockfish in a Web Worker, one search at a time.
let ready = null;
export function engine() {
  return ready ||= new Promise((ok, no) => {
    const w = new Worker('engine/stockfish.js'), t = setTimeout(() => no(new Error('timeout')), 45000);
    let cur = null, queue = Promise.resolve();
    w.onerror = e => { clearTimeout(t); no(e); };
    w.onmessage = e => {
      const l = String(e.data);
      if (l == 'uciok') { clearTimeout(t); ok({ go }); }
      if (!cur) return;
      const m = l.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.*)/);
      if (m && !/bound/.test(l)) cur.out[m[1]] = { cp: m[2] == 'cp' ? +m[3] : +m[3] > 0 ? 10000 - m[3] : -10000 - m[3], pv: m[4].trim().split(' ') };
      if (l.startsWith('bestmove')) { const c = cur; cur = null; c.done(Object.values(c.out)); }
    };
    const go = (fen, multipv, depth) => queue = queue.then(() => new Promise(done => {
      cur = { out: {}, done };
      w.postMessage('setoption name MultiPV value ' + multipv);
      w.postMessage('position fen ' + fen);
      w.postMessage('go depth ' + depth);
    }));
    w.postMessage('uci');
  }).catch(e => { ready = null; throw e; });
}
