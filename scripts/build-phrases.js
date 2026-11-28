/* Builds assets/i18n/phrases.json: every English phrase the site can show.
   1) reads the source files for text; 2) opens each page and dashboard in a headless browser and records what appears.
   Run:  node scripts/build-phrases.js   (needs acorn and puppeteer-core; set CHROME if Chrome is not at /usr/bin/google-chrome) */
const fs = require('fs'), path = require('path'), http = require('http');
const NM = process.env.NM || '/opt/npm-tools/node_modules';
const acorn = require(NM + '/acorn'), puppeteer = require(NM + '/puppeteer-core');
const ROOT = path.join(__dirname, '..');
const FILES = ['js/app.js', 'js/pages.js', 'js/data.js', 'js/tips.js', 'js/film.js', 'js/atmosphere.js', 'js/track.js', 'js/i18n.js'];
const EXTRA = ['Play film', 'Pause film', 'Translation is temporarily unavailable, so some text is shown in English.'];
const ENT = { nbsp: ' ', middot: '·', amp: '&', lt: '<', gt: '>', quot: '"', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', times: '×', larr: '←', rarr: '→', hellip: '…', ndash: '–', mdash: '—', check: '✓', deg: '°', apos: "'", copy: '©' };
const dec = (s) => s.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n] != null ? ENT[n] : m);
const HOLD = /\b(?:Aether Property Networks|Environmental Wellness Lab Groups Inc|ISSA CIMS|ISSA|APN|Stripe|Zillow|Airbnb|Vrbo|Google Maps|Google|Regrid|Xano|Twilio|Brevo|Gemini|Lowe's Pro|Home Depot Pro|Sherwin-Williams)\b|[$€£]?\d[\d,]*(?:\.\d+)?%?/g;
const key = (s) => { let n = 0; return String(s).replace(/\s+/g, ' ').trim().replace(HOLD, () => '{' + (n++) + '}'); };
const good = (k) => /[A-Za-z]{2}/.test(k) && k.length < 1200 && !/[{}]\s*[{}]/.test(k) && !/=>|function\s*\(|\bconst\s|\breturn\b/.test(k);
const out = new Set();
const add = (s) => { const k = key(dec(s)); if (good(k)) out.add(k); };
const addText = (s, pre, post) => {
  s.split(/<[^>]*>/).forEach((piece, i, a) => {
    if (!piece.trim()) return; add(piece);
    if (pre && i === 0) add('0 ' + piece.replace(/^\s+/, '')); if (post && i === a.length - 1) add(piece.replace(/\s+$/, '') + ' 0'); if (pre && post && a.length === 1) add('0 ' + piece.trim() + ' 0');
  });
};
function walk(n) {
  if (!n || typeof n.type !== 'string') return;
  /* the hand-written nav packs in other languages are not English source text */
  if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && n.left.property && n.left.property.name === 'I18N') return;
  if (n.type === 'Literal' && typeof n.value === 'string') addText(n.value, false, false);
  else if (n.type === 'TemplateLiteral') n.quasis.forEach((q, i) => addText(q.value.cooked || '', i > 0, i < n.quasis.length - 1));
  for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
}
FILES.forEach((f) => { try { walk(acorn.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'), { ecmaVersion: 'latest' })); } catch (e) { console.error('parse failed', f, e.message); } });
EXTRA.forEach(add);
const fromSource = new Set(out);

(async () => {
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const p = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(p, (e, d) => { if (e) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', mime[path.extname(p)] || 'text/plain'); s.end(d); }); }).listen(0);
  await new Promise((r) => srv.on('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
  const pg = await br.newPage(); await pg.setViewport({ width: 1300, height: 900 });
  await pg.evaluateOnNewDocument(() => { localStorage.setItem('apn.preview', '1'); localStorage.setItem('apn.langset', '1'); });
  await pg.goto(base + '/?preview=1', { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 800));
  const seen = new Set();
  const grab = async () => { const a = await pg.evaluate(() => { const o = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.nodeType === 1 && /^(SCRIPT|STYLE)$/.test(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }); let n; while ((n = w.nextNode())) { if (n.nodeType === 3) { if (n.nodeValue.trim()) o.push(n.nodeValue); } else for (const at of ['placeholder', 'title', 'aria-label', 'alt', 'data-tip']) if (n.getAttribute(at)) o.push(n.getAttribute(at)); } return o.concat(Array.from(document.querySelectorAll('option')).map((x) => x.textContent)); }); a.forEach((s) => { const k = key(s); if (good(k)) seen.add(k); }); };
  const go = async (h) => { await pg.evaluate((h) => { location.hash = h; }, h); await new Promise((r) => setTimeout(r, 350)); await grab(); };
  for (const h of ['home', 'faq', 'contact', 'privacy', 'terms', 'login']) await go(h);
  const clickAct = async (sel) => { const ok = await pg.evaluate((sel) => { const e = document.querySelector(sel); if (e) { e.click(); return true; } return false; }, sel); await new Promise((r) => setTimeout(r, 300)); if (ok) await grab(); return ok; };
  for (const b of ['night', 'rain', 'snow', 'dusk', 'day']) await clickAct(`[data-act="atmo"][data-k="${b}"]`);
  for (const role of ['customer', 'contractor', 'ops']) {
    await pg.evaluate(() => { location.hash = 'login'; }); await new Promise((r) => setTimeout(r, 300));
    if (!(await clickAct(`[data-act="previewAs"][data-k="${role}"]`))) { console.error('no preview button for', role); continue; }
    await grab();
    for (let round = 0; round < 3; round++) {
      const n = await pg.evaluate(() => document.querySelectorAll('.tabs button').length);
      for (let i = 0; i < n; i++) { await pg.evaluate((i) => { const b = document.querySelectorAll('.tabs button')[i]; if (b) b.click(); }, i); await new Promise((r) => setTimeout(r, 250)); await grab(); }
      if (round === 0) await clickAct('[data-act="startQuote"]');
    }
    await pg.evaluate(() => { const b = document.querySelector('[data-act="signout"]'); if (b) b.click(); });
  }
  await br.close(); srv.close();
  const unmatched = Array.from(seen).filter((k) => !fromSource.has(k)).sort();
  const all = Array.from(new Set([...fromSource, ...unmatched.filter((k) => /[A-Za-z]{3}/.test(k) && /\s/.test(k) || /^[A-Z][a-z]{2,}/.test(k))])).sort();
  fs.mkdirSync(path.join(ROOT, 'assets/i18n'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'assets/i18n/phrases.json'), JSON.stringify(all));
  fs.writeFileSync('/tmp/unmatched.txt', unmatched.join('\n'));
  console.log('source phrases', fromSource.size, '| seen on screen', seen.size, '| unmatched', unmatched.length, '| manifest', all.length, '| bytes', JSON.stringify(all).length);
})();
