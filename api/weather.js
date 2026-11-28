/* Weather reschedule check for exterior jobs. Uses the National Weather Service (free, no key).
   A contractor asking for +24 hours is approved only when the forecast or an active alert for the job's address
   and time window shows real weather; clear-day requests are declined. */
const g = require('../lib/guard');
const UA = { 'User-Agent': 'AetherPropertyNetworks/1.0 (support@supportaether.com)', Accept: 'application/geo+json' };
const to = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms || 9000))]);
const getJ = async (u, h) => { const r = await to(fetch(u, { headers: h || UA })); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

async function geocode(addr) {
  try {
    const j = await getJ('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(addr), { Accept: 'application/json' });
    const m = j.result && j.result.addressMatches && j.result.addressMatches[0];
    if (m) return { lat: m.coordinates.y, lon: m.coordinates.x };
  } catch (e) {}
  if (process.env.GOOGLE_SERVER_KEY) {
    const j = await getJ('https://maps.googleapis.com/maps/api/geocode/json?address=' + encodeURIComponent(addr) + '&key=' + encodeURIComponent(process.env.GOOGLE_SERVER_KEY), { Accept: 'application/json' });
    const l = j.status === 'OK' && j.results[0].geometry.location; if (l) return { lat: l.lat, lon: l.lng };
  }
  return null;
}
const maxMph = (s) => { const n = String(s || '').match(/\d+/g); return n ? Math.max.apply(null, n.map(Number)) : 0; };
const WET = /thunder|rain|shower|drizzle|snow|sleet|freezing|ice|flurr/i;
const SEVERE_EVENT = /tornado|severe thunderstorm|flash flood|flood warning|ice storm|winter storm|blizzard|freezing rain|high wind|extreme|hurricane|tropical|excessive/i;

module.exports = async (req, res) => {
  if (!g.originOk(req)) return res.status(403).json({ error: 'forbidden' });
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = g.body(req); const addr = g.clean(b.address, 200), sector = g.clean(b.sector, 12);
  const start = +b.start, hours = Math.min(Math.max(+b.hours || 4, 1), 10), now = Date.now();
  if (addr.length < 6 || !(start > now - 6 * 3600e3 && start < now + 7 * 864e5)) return res.status(400).json({ error: 'bad_request' });
  try {
    const pt = await geocode(addr);
    if (!pt) return res.status(200).json({ approved: false, reason: 'We could not locate that address to check the weather. Contact support to reschedule.', unavailable: true });
    const p = await getJ(`https://api.weather.gov/points/${pt.lat.toFixed(4)},${pt.lon.toFixed(4)}`);
    const [hourly, alerts] = await Promise.all([getJ(p.properties.forecastHourly), getJ(`https://api.weather.gov/alerts/active?point=${pt.lat.toFixed(4)},${pt.lon.toFixed(4)}`).catch(() => ({ features: [] }))]);
    const end = start + hours * 3600e3, from = Math.min(start, now);
    const win = (hourly.properties.periods || []).filter((x) => { const s = Date.parse(x.startTime), e = Date.parse(x.endTime); return e > Math.max(start, now) && s < end; });
    const sev = (alerts.features || []).map((f) => f.properties).filter((a) => a.severity === 'Severe' || a.severity === 'Extreme' || SEVERE_EVENT.test(a.event || ''));
    if (!win.length && !sev.length) return res.status(200).json({ approved: false, reason: 'The forecast does not reach that far ahead yet. Ask again closer to the start time.', unavailable: true });
    const pop = Math.max(0, ...win.map((x) => (x.probabilityOfPrecipitation && x.probabilityOfPrecipitation.value) || 0));
    const wind = Math.max(0, ...win.map((x) => maxMph(x.windGust || x.windSpeed)));
    const low = win.length ? Math.min(...win.map((x) => x.temperature)) : null;
    const wet = win.find((x) => WET.test(x.shortForecast || '') && ((x.probabilityOfPrecipitation && x.probabilityOfPrecipitation.value) || 0) >= 40);
    const d = { chanceOfPrecip: pop, windMph: wind, lowF: low, alerts: sev.map((a) => a.event), source: 'National Weather Service' };
    let why = null;
    if (sev.length) why = 'An active ' + sev[0].event + ' covers this address.';
    else if (pop >= 60) why = 'The forecast shows precipitation chances of ' + pop + '% during the job window.';
    else if (wet) why = 'The forecast calls for ' + wet.shortForecast.toLowerCase() + ' during the job window (' + ((wet.probabilityOfPrecipitation && wet.probabilityOfPrecipitation.value) || 0) + '% chance).';
    else if (wind >= 35) why = 'Winds up to ' + wind + ' mph are forecast during the job window.';
    else if (sector === 'wash' && low != null && low <= 32) why = 'Temperatures of ' + low + '°F or lower are forecast, which is too cold for pressure washing.';
    if (why) return res.status(200).json({ approved: true, reason: why, details: d });
    return res.status(200).json({ approved: false, reason: 'The forecast for this window is workable (' + pop + '% chance of precipitation, winds up to ' + wind + ' mph), so the job stays on schedule.', details: d });
  } catch (e) { return res.status(200).json({ approved: false, reason: 'The weather service did not respond. Try again in a few minutes.', unavailable: true }); }
};
