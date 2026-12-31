// Stamps docs/sw.js with a hash of the app files, so phones notice an update. --check only verifies.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '../docs'), sw = path.join(root, 'sw.js'), text = fs.readFileSync(sw, 'utf8');
const files = [...eval(text.match(/APP_FILES = (\[.*?\]);/)[1])].map(f => f == './' ? 'index.html' : f);
const h = crypto.createHash('sha256'); for (const f of files) h.update(f).update(fs.readFileSync(path.join(root, f)));
h.update(text.replace(/VERSION = '.*?'/, ''));
const v = h.digest('hex').slice(0, 10), out = text.replace(/VERSION = '.*?'/, `VERSION = '${v}'`);
if (process.argv.includes('--check')) { if (out != text) { console.error('sw.js is stale, run: npm run build'); process.exit(1); } }
else { fs.writeFileSync(sw, out); console.log('version', v); }
