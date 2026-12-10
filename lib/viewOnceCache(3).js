// Incoming view-once (image / video / voice / document) ko message aate hi save karta hai:
//  - RAM mein (10 minute, fast)
//  - aur Mongo mein (24 ghante), taake Heroku restart / deploy ke baad bhi .vv / .nice chalein.
// Sirf wahi messages save hote hain jo bot ne khud decrypt karke dekhe hon. Media file save nahi hoti,
// sirf wo info (keys, url) jo download ke liye chahiye.
const MEM_TTL = Math.max(60000, parseInt(process.env.VIEWONCE_CACHE_MS || String(10 * 60 * 1000), 10));
const DB_TTL = 24 * 60 * 60 * 1000;
const MAX_MEM = 300;
const mem = new Map(); // messageId -> { at, key, message }

// FIX: Baileys 7+ mein kuch view-once messages purane wrapper (viewOnceMessage/V2/V2Extension) ya
// per-media `viewOnce:true` flag ke bina aate hain — sirf Baileys khud top-level `msg.isViewOnce`
// (msg.key ke barabar, msg.message ke andar NAHI) field compute karke batata hai ke ye view-once
// tha. Pehle ye field kahin check hi nahi hota tha, is liye aisi media `record()` ko "view-once
// nahi hai" lagti thi — kabhi cache hi nahi hoti thi. Baad mein .vv/.vv2/.vv3 (reply-based) WhatsApp
// ki "quoted" copy par fallback karte the, jisme privacy ki wajah se mediaKey/url/directPath nahi
// hota — isi liye save hamesha fail hota tha ("No valid media URL or directPath present in
// message"), chahe original message mein ye sab maujood ho (jo [VO-DEBUG] logs confirm karte hain).
// `topLevelFlag` ab caller (record()) se `msg.isViewOnce === true` leta hai.
function innermostViewOnce(message, topLevelFlag) {
  let node = message; let isVO = !!topLevelFlag;
  for (let i = 0; i < 6 && node; i++) {
    if (node.viewOnceMessage || node.viewOnceMessageV2 || node.viewOnceMessageV2Extension) isVO = true;
    const inner = node.viewOnceMessage?.message || node.viewOnceMessageV2?.message || node.viewOnceMessageV2Extension?.message ||
      node.ephemeralMessage?.message || node.documentWithCaptionMessage?.message;
    if (!inner) break;
    node = inner;
  }
  // WhatsApp kabhi view-once ko wrapper ke bajaye media ke andar flag (viewOnce: true) se bhejta hai
  const mediaNode = node && (node.imageMessage || node.videoMessage || node.audioMessage || node.documentMessage);
  if (mediaNode && mediaNode.viewOnce === true) isVO = true;
  return isVO ? node : null;
}

// Mongo mein Buffer / Uint8Array ko base64 mein likhte hain, aur wapas Buffer banate hain (driver Binary deta hai)
function encode(obj) {
  return JSON.stringify(obj, (k, v) => {
    if (v && typeof v === 'object' && v.type === 'Buffer' && Array.isArray(v.data)) return { __b64: Buffer.from(v.data).toString('base64') };
    if (v instanceof Uint8Array) return { __b64: Buffer.from(v).toString('base64') };
    return v;
  });
}
function decode(str) {
  return JSON.parse(str, (k, v) => (v && typeof v === 'object' && typeof v.__b64 === 'string' ? Buffer.from(v.__b64, 'base64') : v));
}

function collection() {
  try { return require('./store').collection || null; } catch (e) { return null; }
}

function remember(id, entry) {
  mem.set(id, entry);
  if (mem.size > MAX_MEM) mem.delete(mem.keys().next().value);
}

let voDebugCount = 0;

// ---- Sender-copy recovery ----
// WhatsApp kabhi view-once ko linked device ko "khaali stub" (message nahi, key.isViewOnce=true) bana kar bhejta hai.
// Toxic-baileys ke mutabiq us waqt sender ki taraf se ek ALAG, chabiyon (mediaKey/url) wali copy bhi aati hai jo view-once
// ke flag ke bina hoti hai. Pehle hum use "normal media" samajh kar phenk dete the. Ab stub aane par aas-paas (VO_LINK_MS,
// default 8s) aane wali aisi media ko us stub ki id par jod dete hain, taake .vv / .nice stub ki id se media nikal sakein.
const LINK_MS = Math.max(2000, parseInt(process.env.VO_LINK_MS || '8000', 10));
const CAND_KEEP_MS = 60 * 1000;
// Sender na mile (copy alag LID se aaye) to sirf waqt par jodte hain: ye ghalat jod ka khatra rakhta hai, is liye window chhoti (3s) aur sirf tab jab jodi akeli ho.
const TIME_ONLY_MS = Math.min(LINK_MS, 3000);
const pendingStubs = new Map(); // stubId -> { at, key, ids:Set, linked }
let candidates = [];            // { at, key, type, node, ids:Set, used }

const userOf = (j) => String(j || '').split('@')[0].split(':')[0];
function senderIds(msg) {
  const k = msg.key || {};
  return new Set([k.remoteJid, k.participant, k.participantAlt, k.remoteJidAlt].map(userOf).filter(Boolean));
}
function plainMedia(message) {
  let node = message;
  for (let i = 0; i < 4 && node; i++) {
    const inner = node.ephemeralMessage?.message || node.documentWithCaptionMessage?.message;
    if (!inner) break;
    node = inner;
  }
  const type = node && ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage'].find((t) => node[t]);
  return type ? { type, node: node[type] } : null;
}
function persist(id, entry) {
  const col = collection();
  if (!col) return;
  col.updateOne({ _id: `vo:${id}` }, { $set: { at: entry.at, data: encode({ key: entry.key, message: entry.message }) } }, { upsert: true })
    .catch(() => {});
}
function link(stubId, cand, why) {
  const entry = { at: Date.now(), key: cand.key, message: { [cand.type]: cand.node } };
  remember(stubId, entry);
  persist(stubId, entry);
  cand.used = true;
  const st = pendingStubs.get(stubId);
  if (st) st.linked = true;
  console.log(`[VO-LINK] stub ${stubId} <- sender copy ${cand.key.id} (${why}) mediaKey=${cand.node.mediaKey?.length ? 'yes' : 'NO'}`);
}
function closest(list, at) { return list.slice().sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]; }
function tryLink() {
  const now = Date.now();
  candidates = candidates.filter((c) => !c.used && now - c.at <= CAND_KEEP_MS);
  const stubs = [...pendingStubs.entries()].filter(([, st]) => !st.linked);
  for (const [sid, st] of stubs) {
    const near = candidates.filter((c) => !c.used && Math.abs(c.at - st.at) <= LINK_MS);
    if (!near.length) continue;
    let hit = near.find((c) => c.key.id === sid); let why = 'same id';
    if (!hit) {
      const same = near.filter((c) => [...c.ids].some((x) => st.ids.has(x)));
      if (same.length) { hit = closest(same, st.at); why = 'same sender'; }
    }
    if (!hit && stubs.length === 1) {
      const tight = near.filter((c) => Math.abs(c.at - st.at) <= TIME_ONLY_MS);
      if (tight.length === 1 && near.length === 1) { hit = tight[0]; why = 'unique pair in time window'; }
    }
    if (hit) link(sid, hit, why);
  }
}
// bot.js: jab koi view-once stub (khaali, isViewOnce=true) aaye
function noteStub(msg) {
  const id = msg?.key?.id;
  if (!id || pendingStubs.has(id)) return;
  pendingStubs.set(id, { at: Date.now(), key: msg.key, ids: senderIds(msg), linked: false });
  if (pendingStubs.size > 100) pendingStubs.delete(pendingStubs.keys().next().value);
  tryLink(); // copy stub se pehle aa chuki ho to
  const t = setTimeout(() => {
    const st = pendingStubs.get(id);
    if (st && !st.linked) console.log(`[VO-LINK] stub ${id}: ${Math.round(LINK_MS / 1000)}s mein sender copy nahi aayi`);
    pendingStubs.delete(id);
  }, LINK_MS + 500);
  if (t.unref) t.unref();
}
function noteCandidate(msg) {
  const k = msg.key || {};
  const rj = String(k.remoteJid || '');
  if (k.fromMe || rj === 'status@broadcast' || rj.endsWith('@newsletter')) return;
  const m = plainMedia(msg.message);
  if (!m || !m.node.mediaKey || !(m.node.url || m.node.directPath)) return;
  candidates.push({ at: Date.now(), key: { remoteJid: k.remoteJid, fromMe: false, id: k.id, participant: k.participant }, type: m.type, node: m.node, ids: senderIds(msg), used: false });
  if (candidates.length > 80) candidates.shift();
  tryLink();
}
// true = ye sach mein view-once media tha aur yaad kar liya gaya (bot.js isi par autosave ka faisla karta hai)
function record(msg) {
  try {
    const id = msg?.key?.id;
    if (!id || !msg.message) return false;
    const content = innermostViewOnce(msg.message, msg.isViewOnce === true);
    if (!content) {
      // Debug: media jo view-once nahi samjha gaya (pehli 30 baar), taake asli format log mein dikhe
      const top = Object.keys(msg.message);
      const mk = top.find((k) => /image|video|audio|document/i.test(k));
      // FIX: pehle ye sirf DM ke liye log hota tha — groups mein detection-miss bilkul
      // silent tha (na STUB, na VO-DEBUG), isliye "decrypt fail tha" aur "decrypt to ho gaya
      // lekin view-once detect nahi hua" mein farq karna namumkin tha. Status abhi bhi
      // exclude hai (bohot zyada noise, aur abhi tak status ka masla report nahi hua).
      const notStatus = String(msg.key.remoteJid || '') !== 'status@broadcast';
      try { noteCandidate(msg); } catch (e) { /* candidate kabhi message handling na roke */ }
      if (mk && notStatus && voDebugCount++ < 60) {
        console.log(`[VO-DEBUG] media id=${id} from=${msg.key.remoteJid} isViewOnce=${msg.isViewOnce} top=${top.join(',')} media=${Object.keys(msg.message[mk] || {}).join(',')}`);
      }
      return false;
    }
    const entry = {
      at: Date.now(),
      key: { remoteJid: msg.key.remoteJid, fromMe: !!msg.key.fromMe, id, participant: msg.key.participant },
      message: content,
    };
    remember(id, entry);
    const mn = content.imageMessage || content.videoMessage || content.audioMessage || content.documentMessage || {};
    console.log(`[VO] saved ${id} mediaKey=${mn.mediaKey?.length ? 'yes' : 'NO'} fromMe=${!!msg.key.fromMe}`);
    const col = collection();
    if (col) {
      col.updateOne({ _id: `vo:${id}` }, { $set: { at: entry.at, data: encode({ key: entry.key, message: entry.message }) } }, { upsert: true })
        .catch(() => {});
    }
    return true;
  } catch (e) { /* cache kabhi message handling ko na roke */ return false; }
}

// Pehle RAM, phir Mongo (restart ke baad). Nahi mila to null.
async function get(id) {
  if (!id) return null;
  const m = mem.get(id);
  if (m && Date.now() - m.at <= MEM_TTL) return m;
  const col = collection();
  if (!col) return null;
  try {
    const d = await col.findOne({ _id: `vo:${id}` });
    if (!d || Date.now() - d.at > DB_TTL) return null;
    const parsed = decode(d.data);
    const entry = { at: d.at, key: parsed.key, message: parsed.message };
    remember(id, entry);
    return entry;
  } catch (e) {
    return null;
  }
}

module.exports = { record, get, innermostViewOnce, encode, decode, noteStub, noteCandidate };
