// WhatsApp-Web ka `version` jo har socket ko diya jata hai.
// Galat/purana version = WhatsApp connection ki shuruaat hi reject kar deta hai ("Connection closed, reason: 405") — sab numbers par ek saath.
//
// Pehle: fetchLatestBaileysVersion() GitHub ki list se version laata tha, aur list na mile to chup chaap purana bundled version deta tha
// (throw nahi karta, sirf isLatest:false), jise code 6 ghante cache kar leta tha. Ab:
//   1. asli maujooda version web.whatsapp.com se (fetchLatestWaWebVersion),
//   2. warna Baileys ki list (sirf agar sach mein "latest" ho),
//   3. warna pichla achha cache, warna undefined (Baileys apna default),
//   - fallback/purana version KABHI cache nahi hota; cache sirf 30 minute; 405 aaye to foran dobara fetch (invalidateWaVersion).
const baileys = require('@whiskeysockets/baileys');

const TTL_MS = 30 * 60 * 1000;
const FAIL_PAUSE_MS = 60 * 1000; // dono fetch fail hon to 1 minute tak dobara try nahi (socket banane mein deri na ho)
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

let cache = null; // { v, t }
let inflight = null;
let failedAt = 0;

async function fetchFresh() {
  try {
    if (typeof baileys.fetchLatestWaWebVersion === 'function') {
      const r = await withTimeout(baileys.fetchLatestWaWebVersion({}), 10000);
      if (r && r.isLatest !== false && Array.isArray(r.version)) return { v: r.version, src: 'web.whatsapp.com' };
    }
  } catch (e) { /* neeche agla tareeka */ }
  try {
    const r = await withTimeout(baileys.fetchLatestBaileysVersion(), 10000);
    if (r && r.isLatest !== false && Array.isArray(r.version)) return { v: r.version, src: 'baileys list' };
  } catch (e) { /* neeche pichla cache */ }
  return null;
}

async function getWaVersion() {
  // TEST SWITCH (Config Var WA_VERSION): view-once debugging ke liye.
  //   WA_VERSION=default      -> koi version nahi bhejte, Baileys ka apna bundled version chalega
  //   WA_VERSION=2.3000.12345 -> yehi version pin (3 hissay, . ya , se)
  // Khali/na ho to pehle jaisa (web.whatsapp.com se taaza version). Dhyan: bohot purana version 405 de sakta hai.
  const ov = String(process.env.WA_VERSION || '').trim().toLowerCase();
  if (ov === 'default' || ov === 'baileys') {
    if (!global.__waVerLogged) { global.__waVerLogged = 1; console.log('[WA-VERSION] override: Baileys ka bundled default version (WA_VERSION=default)'); }
    return undefined;
  }
  if (/^\d+[.,]\d+[.,]\d+$/.test(ov)) {
    const arr = ov.split(/[.,]/).map(Number);
    if (!global.__waVerLogged) { global.__waVerLogged = 1; console.log(`[WA-VERSION] override: ${arr.join('.')} (WA_VERSION)`); }
    return arr;
  }
  if (cache && Date.now() - cache.t < TTL_MS) return cache.v;
  if (inflight) return inflight;
  if (Date.now() - failedAt < FAIL_PAUSE_MS) return cache ? cache.v : undefined; // abhi fetch fail hua tha: 1 minute ruk kar
  inflight = (async () => {
    const r = await fetchFresh();
    if (r) {
      const changed = !cache || cache.v.join('.') !== r.v.join('.');
      cache = { v: r.v, t: Date.now() };
      failedAt = 0;
      if (changed) console.log(`[WA-VERSION] version ${r.v.join('.')} (${r.src})`);
      return r.v;
    }
    failedAt = Date.now();
    console.warn(`[WA-VERSION] taaza version nahi mila — ${cache ? 'pichla achha version chal raha hai' : 'Baileys ka apna default chalega'}`);
    return cache ? cache.v : undefined;
  })().finally(() => { inflight = null; });
  return inflight;
}

// 405 aaye to agla socket banne se pehle version dobara fetch ho
function invalidateWaVersion() {
  if (cache) cache.t = 0;
  failedAt = 0;
}

module.exports = { getWaVersion, invalidateWaVersion };
