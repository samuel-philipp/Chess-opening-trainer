// Plays every lesson in an iPhone 13 sized browser, then checks games, progress and offline use.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../docs'), shots = process.env.SHOTS, BASE = '/opening-trainer/';
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; if (!u.startsWith(BASE)) { r.writeHead(404); return r.end(); } u = u.slice(BASE.length) || 'index.html';
  fs.readFile(path.join(root, u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[u.split('.').pop()] || 'text/plain' }); r.end(d); }); });
let failed = 0; const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, extra); };
const PHONE = { viewport: { width: 390, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1' };
srv.listen(0, async () => {
  const U = `http://localhost:${srv.address().port}${BASE}`, b = await chromium.launch(), errors = [];
  const open = async (o = {}) => { const c = await b.newContext({ ...PHONE, ...o }), p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() == 'error' && errors.push(m.text())); await p.goto(U); await p.waitForSelector('h1'); return p; };
  const tapMove = async (p, u) => { await p.tap(`[data-s=${u.slice(0, 2)}]`); await p.tap(`[data-s=${u.slice(2, 4)}]`); };
  const snap = async (p, n) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${n}.png` }); } };
  const at = (p, h) => p.evaluate(h => { location.hash = h; }, h);
  const turnAt = (p, n) => p.waitForFunction(n => document.querySelector('#turn')?.textContent == 'Your move' && document.querySelectorAll('#moves button').length == n, n);
  const p0 = await open(), lines = await p0.evaluate(async () => (await import('./core.js')).LINES.map(l => ({ id: l.id, side: l.op.side, skip: l.skip, steps: l.steps.map(s => [s.uci, s.color]) })));
  const part = process.argv[2]; // `lessons` or `ui` runs one half
  const jobs = part == 'ui' ? [] : [...lines], total = jobs.length; let done = 0;
  await Promise.all(Array.from({ length: jobs.length && 16 }, async () => { const p = await open(); for (let l; l = jobs.shift();) try {
    await at(p, `#/l/${l.id}/drill`);
    for (let i = l.skip; i < l.steps.length; i++) if (l.steps[i][1] == l.side) { await turnAt(p, i); await p.waitForTimeout(30); await tapMove(p, l.steps[i][0]); }
    await p.waitForFunction(() => /Flawless/.test(document.querySelector('#fb')?.textContent)); done++; await at(p, '#/');
  } catch (e) { console.log('  ', l.id, e.message.split('\n')[0]); await at(p, '#/'); } }));
  check('every lesson finishes flawlessly', done == total, `${done}/${total}`);

  if (part == 'lessons') { check('no page errors', !errors.length, errors.join(' | ')); await b.close(); process.exit(failed ? 1 : 0); }
  const p = await open(); await snap(p, '1-home');
  await p.tap('.card >> nth=3'); await p.tap('.seg button:has-text("Traps")'); await snap(p, '2-opening');
  await p.tap('[data-id=fr-a-milner]'); await p.waitForSelector('text=Play c5'); await snap(p, '3-learn');
  await p.tap('.seg button:has-text("Practice")');
  await p.waitForSelector('.tool:has-text("Hint")');
  const l = lines.find(x => x.id == 'fr-a-milner'); let n = 0;
  for (const u of ['c7c5', 'b8c6', 'd8b6', 'c5d4']) { const i = l.steps.findIndex((s, k) => k >= n && s[0] == u); await turnAt(p, i); await p.waitForTimeout(40); await tapMove(p, u); n = i + 1; }
  const k = l.steps.findIndex((s, j) => j >= n && s[1] == 'b'); await turnAt(p, k); await p.waitForTimeout(40); await tapMove(p, 'c6d4');
  check('falling into the trap is explained', /walked into the trap/.test(await p.textContent('#fb'))); await snap(p, '4-blunder');
  await p.tap('text=Try again'); check('try again gives the move back', await p.textContent('#turn') == 'Your move');
  await p.tap('.tool:has-text("Back")'); check('earlier position shown', await p.textContent('#turn') == 'Earlier position'); await p.tap('.tool:has-text("Forward")');
  await p.tap('.tool:has-text("Hint")'); check('hint marks a square', await p.locator('.sq.hint').count() == 1);
  // drag with a finger
  const c = await p.context().newCDPSession(p), mid = async s => { const r = await p.locator(`[data-s=${s}]`).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const good = l.steps[k][0], A = await mid(good.slice(0, 2)), B = await mid(good.slice(2, 4)), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await T('touchStart', [A]); for (let i = 1; i <= 6; i++) await T('touchMove', [{ x: A.x + (B.x - A.x) * i / 6, y: A.y + (B.y - A.y) * i / 6 }]); await snap(p, '5-drag'); await T('touchEnd', []);
  check('dragging plays the move', await p.locator('#moves button').count() == k + 1);
  await p.tap('.seg button:has-text("Show trap")'); await p.waitForSelector('.btn:has-text("Previous")'); for (let i = 0; i < 20 && await p.locator('.btn:has-text("Next")').count(); i++) await p.tap('.btn:has-text("Next")'); await snap(p, '6-trap');
  check('trap demo reaches the end', /queen is gone/.test(await p.textContent('#fb')));
  await p.goBack(); check('back returns to the opening', await p.locator('.hero').count() == 1);
  await at(p, '#/progress'); await snap(p, '7-progress');

  // review session, seeded progress
  const seeded = { lines: Object.fromEntries(lines.map((l, i) => [l.id, { n: 3, s: i % 5, t: 1, due: i < 2 ? 1 : 9e15 }])), days: {}, level: '1' };
  const r = await open({ colorScheme: 'dark' }); await r.evaluate(d => localStorage.setItem('opening-trainer-v1', JSON.stringify(d)), seeded); await r.reload(); await r.waitForSelector('.card');
  check('home offers the due lines', /2 lines to review/.test(await r.textContent('#screen'))); await snap(r, '8-home-dark');
  await r.tap('text=lines to review'); check('review starts', /1 of 2/.test(await r.textContent('#lsub'))); await r.waitForTimeout(500); await snap(r, '9-review-dark');
  await at(r, '#/progress'); const dl = r.waitForEvent('download'); await r.evaluate(() => navigator.canShare = undefined); await r.tap('text=Save backup'); const bak = await (await dl).path();
  await r.evaluate(() => localStorage.clear()); await r.reload(); await r.waitForSelector('h1'); await r.setInputFiles('input[type=file]', bak); await r.waitForSelector('text=Progress restored');
  check('backup restores progress', !/^0/.test(await r.textContent('.stats b'))); await snap(r, '10-progress-dark');

  // offline: wait for the service worker, cut the network, relaunch, play the engine
  await p.waitForFunction(() => /Ready/.test(document.querySelector('#offline')?.textContent), null, { timeout: 30000 });
  await p.context().setOffline(true); srv.close(); srv.closeAllConnections(); await p.goto(U); await p.waitForSelector('.card');
  check('app relaunches offline', true); check('font is available offline', await p.evaluate(async () => (await document.fonts.load('16px Geist')).length > 0));
  await p.tap('#tabbar button:has-text("Play")'); await snap(p, '11-play'); await p.tap('text=Start game');
  await p.waitForFunction(() => /Follow the plans/.test(document.querySelector('#fb')?.textContent), null, { timeout: 30000 }); await p.waitForFunction(() => document.querySelector('#turn').textContent == 'Your move');
  await tapMove(p, 'h2h4'); await p.waitForFunction(() => document.querySelector('#fb.on'), null, { timeout: 20000 }); check('engine reviews a move offline', /Mistake|Inaccuracy|Blunder/.test(await p.textContent('#fb')), await p.textContent('#fb')); await snap(p, '12-game');

  // layouts
  for (const [name, w, h] of [['Safari with toolbars', 390, 664], ['small phone', 320, 568], ['landscape', 750, 369]]) {
    await p.setViewportSize({ width: w, height: h }); await at(p, '#/l/pz-nf6-main/learn'); await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), a = r('#actions'), f = r('#fb'), w = r('#wrap'); return { over: document.documentElement.scrollWidth - innerWidth, bottom: a.bottom <= innerHeight + 1, coach: Math.round(f.height), board: Math.round(w.width), fits: w.bottom <= innerHeight + 1 }; });
    check('layout: ' + name, m.over <= 0 && m.bottom && m.fits && m.coach >= 60, JSON.stringify(m)); await snap(p, 'layout-' + w); await at(p, '#/');
  }
  check('no page errors', !errors.length, errors.join(' | '));
  await b.close(); process.exit(failed ? 1 : 0);
});
