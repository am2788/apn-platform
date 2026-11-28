/* Translates site phrases with Google Cloud Translation (uses GOOGLE_SERVER_KEY).
   Only phrases listed in assets/i18n/phrases.json are accepted, so customer data is never sent out and the endpoint
   cannot be used as a general translator. Results are cached in shared storage when it is connected,
   and a daily character cap (TRANSLATE_DAILY_CAP, default 1,000,000) limits cost. */
const crypto = require('crypto');
const store = require('../lib/store'); const g = require('../lib/guard');
const PHRASES = (() => { try { return new Set(require('../assets/i18n/phrases.json')); } catch (e) { return new Set(); } })();
const GCODE = { he: 'iw' };
const LANGS = new Set('af sq am ar hy az eu be bn bs bg ca ceb zh-CN zh-TW co hr cs da nl eo et fi fr fy gl ka de el gu ht ha haw he hi hmn hu is ig id ga it ja jv kn kk km rw ko ku ky lo la lv lt lb mk mg ms ml mt mi mr mn my ne no ny or ps fa pl pt pa ro ru sm gd sr st sn sd si sk sl so es su sw sv tl tg ta tt te th tr tk uk ur ug uz vi cy xh yi yo zu'.split(' '));
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const dec = (s) => s.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const enc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* {0} markers travel inside no-translate spans so they come back untouched */
const toHtml = (k) => enc(k).replace(/\{(\d+)\}/g, '<span translate="no">{$1}</span>');
const fromHtml = (h) => dec(h.replace(/<span[^>]*>(\{\d+\})<\/span>/g, '$1').replace(/<[^>]+>/g, ''));
let memDay = '', memChars = 0;

module.exports = async (req, res) => {
  if (!g.originOk(req)) return res.status(403).json({ error: 'forbidden' });
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const apiKey = process.env.GOOGLE_SERVER_KEY;
  if (!apiKey) return res.status(503).json({ error: 'not_configured' });
  const b = g.body(req); const lang = String(b.lang || '');
  if (!LANGS.has(lang)) return res.status(400).json({ error: 'bad_lang' });
  const q = Array.isArray(b.q) ? b.q.slice(0, 80).map(String) : [];
  if (!q.length) return res.status(400).json({ error: 'empty' });
  const ok = q.filter((k) => k.length <= 1200 && PHRASES.has(k));
  const out = {}; let miss = ok;
  const has = store.configured(); const hkey = 'tr:' + lang;
  try {
    if (has && ok.length) {
      const hit = await store.cmd(['HMGET', hkey].concat(ok.map(sha)));
      miss = [];
      ok.forEach((k, i) => { if (hit && hit[i]) out[k] = hit[i]; else miss.push(k); });
    }
    if (miss.length) {
      const chars = miss.reduce((n, k) => n + k.length, 0), cap = +process.env.TRANSLATE_DAILY_CAP || 1000000;
      const day = new Date().toISOString().slice(0, 10); let used;
      if (has) used = await store.cmd(['INCRBY', 'trchars:' + day, chars]); else { if (memDay !== day) { memDay = day; memChars = 0; } used = memChars += chars; }
      if (has && used === chars) await store.cmd(['EXPIRE', 'trchars:' + day, 172800]);
      if (used > cap) return res.status(429).json({ error: 'daily_cap' });
      const r = await fetch('https://translation.googleapis.com/language/translate/v2?key=' + encodeURIComponent(apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: miss.map(toHtml), source: 'en', target: GCODE[lang] || lang, format: 'html' })
      });
      const j = await r.json();
      if (!r.ok || !j.data) return res.status(502).json({ error: 'translate_unavailable', detail: String((j.error && (j.error.status || j.error.message)) || r.status).slice(0, 120) });
      const rows = []; const fresh = {};
      j.data.translations.forEach((t, i) => { const v = fromHtml(t.translatedText || ''); if (v) { out[miss[i]] = v; fresh[sha(miss[i])] = v; } });
      if (has && Object.keys(fresh).length) { Object.keys(fresh).forEach((h) => rows.push(h, fresh[h])); await store.cmd(['HSET', hkey].concat(rows)); }
    }
    return res.status(200).json({ t: out });
  } catch (e) { return res.status(502).json({ error: 'failed' }); }
};
