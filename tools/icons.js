// Draws the app icon and the iPhone 13 launch screens from the knight in index.html
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const docs = path.join(__dirname, '../docs'), knight = fs.readFileSync(docs + '/index.html', 'utf8').match(/<g id="p-wn".*?<\/g>/s)[0];
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const shot = async (file, w, h, bg, size) => {
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${bg}"><svg width="${size}" height="${size}" viewBox="0 0 40 40">${size == w * .72 ? '' : '<rect width="40" height="40" rx="9" fill="#2459e0"/>'}<g transform="translate(20 20) scale(${size == w * .72 ? 1 : .78}) translate(-20.6 -20)">${knight}</g></svg>`);
    await p.screenshot({ path: `${docs}/icons/${file}.png` });
  };
  for (const [f, s] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) await shot(f, s, s, '#2459e0', s * .72);
  await shot('splash-light', 1170, 2532, '#ffffff', 300); await shot('splash-dark', 1170, 2532, '#121314', 300);
  await b.close();
})();
