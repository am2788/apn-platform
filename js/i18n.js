/* Whole-site translation. English is the source; every other language is translated phrase by phrase.
   - Phrases come from assets/i18n/phrases.json (the only text the server will translate), so names, addresses and
     other customer data are never sent for translation.
   - Translations are cached in this browser, and on the server when shared storage is connected.
   - Numbers and brand names are held out of the translation and put back afterwards. */
(function () {
  const APN = window.APN = window.APN || {};
  /* [code, native name]. Every language Google Cloud Translation supports. */
  APN.LANGS = [['en', 'English'], ['af', 'Afrikaans'], ['sq', 'Shqip'], ['am', 'አማርኛ'], ['ar', 'العربية'], ['hy', 'Հայերեն'], ['az', 'Azərbaycanca'], ['eu', 'Euskara'], ['be', 'Беларуская'], ['bn', 'বাংলা'], ['bs', 'Bosanski'], ['bg', 'Български'], ['ca', 'Català'], ['ceb', 'Cebuano'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['co', 'Corsu'], ['hr', 'Hrvatski'], ['cs', 'Čeština'], ['da', 'Dansk'], ['nl', 'Nederlands'], ['eo', 'Esperanto'], ['et', 'Eesti'], ['fi', 'Suomi'], ['fr', 'Français'], ['fy', 'Frysk'], ['gl', 'Galego'], ['ka', 'ქართული'], ['de', 'Deutsch'], ['el', 'Ελληνικά'], ['gu', 'ગુજરાતી'], ['ht', 'Kreyòl ayisyen'], ['ha', 'Hausa'], ['haw', 'ʻŌlelo Hawaiʻi'], ['he', 'עברית'], ['hi', 'हिन्दी'], ['hmn', 'Hmoob'], ['hu', 'Magyar'], ['is', 'Íslenska'], ['ig', 'Igbo'], ['id', 'Bahasa Indonesia'], ['ga', 'Gaeilge'], ['it', 'Italiano'], ['ja', '日本語'], ['jv', 'Basa Jawa'], ['kn', 'ಕನ್ನಡ'], ['kk', 'Қазақша'], ['km', 'ខ្មែរ'], ['rw', 'Kinyarwanda'], ['ko', '한국어'], ['ku', 'Kurdî'], ['ky', 'Кыргызча'], ['lo', 'ລາວ'], ['la', 'Latina'], ['lv', 'Latviešu'], ['lt', 'Lietuvių'], ['lb', 'Lëtzebuergesch'], ['mk', 'Македонски'], ['mg', 'Malagasy'], ['ms', 'Bahasa Melayu'], ['ml', 'മലയാളം'], ['mt', 'Malti'], ['mi', 'Māori'], ['mr', 'मराठी'], ['mn', 'Монгол'], ['my', 'မြန်မာ'], ['ne', 'नेपाली'], ['no', 'Norsk'], ['ny', 'Chichewa'], ['or', 'ଓଡ଼ିଆ'], ['ps', 'پښتو'], ['fa', 'فارسی'], ['pl', 'Polski'], ['pt', 'Português'], ['pa', 'ਪੰਜਾਬੀ'], ['ro', 'Română'], ['ru', 'Русский'], ['sm', 'Gagana Samoa'], ['gd', 'Gàidhlig'], ['sr', 'Српски'], ['st', 'Sesotho'], ['sn', 'chiShona'], ['sd', 'سنڌي'], ['si', 'සිංහල'], ['sk', 'Slovenčina'], ['sl', 'Slovenščina'], ['so', 'Soomaali'], ['es', 'Español'], ['su', 'Basa Sunda'], ['sw', 'Kiswahili'], ['sv', 'Svenska'], ['tl', 'Filipino'], ['tg', 'Тоҷикӣ'], ['ta', 'தமிழ்'], ['tt', 'Татарча'], ['te', 'తెలుగు'], ['th', 'ไทย'], ['tr', 'Türkçe'], ['tk', 'Türkmençe'], ['uk', 'Українська'], ['ur', 'اردو'], ['ug', 'ئۇيغۇرچە'], ['uz', 'Oʻzbekcha'], ['vi', 'Tiếng Việt'], ['cy', 'Cymraeg'], ['xh', 'isiXhosa'], ['yi', 'ייִדיש'], ['yo', 'Yorùbá'], ['zu', 'isiZulu']];
  const RTL = ['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi'];
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  /* held out of translation: names and numbers */
  const HOLD = /\b(?:Aether Property Networks|Environmental Wellness Lab Groups Inc|ISSA CIMS|ISSA|APN|Stripe|Zillow|Airbnb|Vrbo|Google Maps|Google|Regrid|Xano|Twilio|Brevo|Gemini|Lowe's Pro|Home Depot Pro|Sherwin-Williams)\b|[$€£]?\d[\d,]*(?:\.\d+)?%?/g;
  const key = s => { const hold = []; const k = norm(s).replace(HOLD, m => { hold.push(m); return '{' + (hold.length - 1) + '}'; }); return { k, hold }; };
  const fill = (t, hold) => t.replace(/\{(\d+)\}/g, (m, i) => hold[+i] != null ? hold[+i] : m);
  APN.i18n = { key, fill, norm, lang: 'en', state: 'idle', dict: {}, listeners: [], native: c => (APN.LANGS.find(l => l[0] === c) || [])[1] };
  const I = APN.i18n;
  let MAN = null, manLoading = false, need = new Set(), timer = 0, busy = 0, fails = 0, saveT = 0, applying = false;
  const orig = new WeakMap(), aorig = new WeakMap();
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip'];
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, NOSCRIPT: 1 };
  const supported = c => APN.LANGS.some(l => l[0] === c);

  const loadManifest = () => {
    if (MAN || manLoading) return; manLoading = true;
    fetch('assets/i18n/phrases.json').then(r => r.json()).then(a => { MAN = new Set(a); manLoading = false; I.apply(document.body); }).catch(() => { manLoading = false; });
  };
  const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('apn.tr.' + I.lang, JSON.stringify(I.dict)); } catch (e) {} }, 400); };
  const notify = () => I.listeners.forEach(f => { try { f(); } catch (e) {} });

  function flush() {
    timer = 0; if (!need.size || I.lang === 'en' || I.state === 'unavailable') return;
    if (busy >= 2) { timer = setTimeout(flush, 150); return; }
    const batch = Array.from(need).slice(0, 60); batch.forEach(k => need.delete(k));
    const lang = I.lang; busy++;
    fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, q: batch }) })
      .then(r => r.json().then(j => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok || !j.t) throw new Error(j && j.error || 'failed');
        if (lang !== I.lang) return;
        Object.keys(j.t).forEach(k => { I.dict[k] = j.t[k]; }); persist(); fails = 0; I.state = 'ready';
        I.apply(document.body); notify();
      })
      .catch(e => {
        fails++; I.state = fails > 2 ? 'unavailable' : 'retry';
        if (I.state === 'unavailable') { I.listeners.forEach(f => { try { f('unavailable'); } catch (x) {} }); }
        else batch.forEach(k => need.add(k));
      })
      .finally(() => { busy--; if (need.size && I.state !== 'unavailable') { clearTimeout(timer); timer = setTimeout(flush, fails ? 800 * fails : 40); } });
  }
  const want = k => { if (MAN && MAN.has(k) && !I.dict[k]) { need.add(k); if (!timer) timer = setTimeout(flush, 40); } };

  /* translate one string now; unknown phrases are fetched and the page updates when they arrive */
  I.tr = s => {
    if (I.lang === 'en' || s == null) return s;
    const { k, hold } = key(s); if (!/[A-Za-z]{2}/.test(k)) return s;
    const t = I.dict[k]; if (t) return fill(t, hold);
    if (MAN && !MAN.has(k)) { const sg = seg(s); if (sg != null) return sg; return s; }
    want(k); return s;
  };
  /* sentences that carry a name or a list ("Welcome back, Sam", "Needs: A, B") are translated piece by piece */
  const seg = (s) => {
    const parts = norm(s).match(/[^,:;\u00B7]+[,:;\u00B7]*\s*/g); if (!parts || parts.length < 2) return null;
    let any = false;
    const out = parts.map((p) => {
      const m = p.match(/^(\s*)([\s\S]*?)([,:;\u00B7\s]*)$/), core = m[2]; if (!core) return p;
      const q = key(core), t = I.dict[q.k]; if (t) { any = true; return m[1] + fill(t, q.hold) + m[3]; }
      if (MAN && MAN.has(q.k)) want(q.k); return p;
    });
    return any ? out.join('') : null;
  };
  const doText = (node) => {
    const cur = node.nodeValue, rec = orig.get(node), src = rec && cur === rec.out ? rec.src : cur;
    if (!src || !src.trim()) return;
    const out = (src.match(/^\s*/)[0]) + I.tr(src.trim()) + (src.match(/\s*$/)[0]);
    if (out !== cur) node.nodeValue = out;
    orig.set(node, { src, out });
  };
  const doAttrs = (el) => {
    for (const a of ATTRS) {
      if (!el.hasAttribute || !el.hasAttribute(a)) continue;
      const cur = el.getAttribute(a); let m = aorig.get(el); if (!m) { m = {}; aorig.set(el, m); }
      const rec = m[a], src = rec && cur === rec.out ? rec.src : cur; if (!src || !src.trim()) continue;
      const out = I.tr(src); if (out !== cur) el.setAttribute(a, out); m[a] = { src, out };
    }
  };
  const inNo = el => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { if (SKIP[e.tagName] || e.getAttribute('translate') === 'no') return true; } return false; };
  I.apply = (root) => {
    if (I.lang === 'en' || !root) return;
    applying = true; if (obs) obs.disconnect();
    try {
      if (root.nodeType === 3) { if (!inNo(root.parentNode)) doText(root); }
      else if (root.nodeType === 1 && !inNo(root)) {
        doAttrs(root);
        const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && (SKIP[n.tagName] || n.getAttribute('translate') === 'no') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
        let n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
      }
    } finally { applying = false; if (obs) obs.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  };
  /* keep dynamic text (toasts, chips, re-renders) translated */
  let obs = null, pend = new Set(), raf = 0;
  const startObs = () => {
    if (obs || !window.MutationObserver) return;
    obs = new MutationObserver(ms => {
      if (applying || I.lang === 'en') return;
      ms.forEach(m => { if (m.type === 'characterData') pend.add(m.target); else m.addedNodes.forEach(n => pend.add(n)); });
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; const a = Array.from(pend); pend.clear(); a.forEach(n => { if (n.isConnected) I.apply(n); }); });
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  };

  I.set = (code) => {
    if (!supported(code)) code = 'en';
    I.lang = code; I.state = 'idle'; fails = 0; need.clear(); I.dict = {};
    const de = document.documentElement; de.lang = code; de.dir = RTL.includes(code) ? 'rtl' : 'ltr';
    if (code !== 'en') {
      try { I.dict = JSON.parse(localStorage.getItem('apn.tr.' + code) || '{}') || {}; } catch (e) { I.dict = {}; }
      Object.assign(I.dict, (APN.PACKS || {})[code] || {});
      startObs(); loadManifest();
      I.apply(document.body);
    }
    notify();
  };
  /* first visit: use the browser's language when we support it */
  I.detect = () => {
    const raw = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    const lc = raw.toLowerCase(); if (/^zh-(tw|hk|mo|hant)/.test(lc)) return 'zh-TW'; if (lc.startsWith('zh')) return 'zh-CN';
    const base = lc.split('-')[0]; const code = base === 'iw' ? 'he' : base === 'nb' || base === 'nn' ? 'no' : base;
    return supported(code) ? code : 'en';
  };
})();
