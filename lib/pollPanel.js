// WhatsApp Poll-based settings panel.
// PHASE 1 (abhi ye file): sirf "self" (khud ke number ke, group se judi nahi) on/off settings.
//
// SHAPE: har command apna ALAG poll-question hai (jaise "Antidelete" apna sawal, jawab
// "On"/"Off") — ek badi checklist nahi. Har poll independently persist hoti hai (Mongo
// mein uska record + asal content/secret save hota hai, taake dyno restart ke baad bhi
// vote kaam kare). .panel dobara chalane se sirf WO polls bhejta hai jo abhi tak nahi
// bheji gayin — jo pehle se maujood hain unhe dobara nahi banata.
//
// Admin-groups wali poll, all-groups wali poll, in-group filtered view, aur mode-wale
// features (antilink: Off/Delete/Kick/Warn) — ye sab agle phase mein, isi shape par.
//
// Agar vote register na ho ya "[PANEL-DEBUG] ... failed" jaisi line aaye, wahi log bhej dena.

const {
  getAggregateVotesInPollMessage,
  decryptPollVote,
  getKeyAuthor,
  jidNormalizedUser,
  normalizeMessageContent,
  BufferJSON,
} = require('@whiskeysockets/baileys');
const store = require('./store');

// key = store.setInstanceSettings() ka field, label = poll ka sawal (question) text
const SELF_TOGGLES = [
  { key: 'antideleteOn', label: 'Antidelete' },
  { key: 'antieditOn', label: 'Antiedit' },
  { key: 'statusView', label: 'Status View' },
  { key: 'autoRead', label: 'Auto Read' },
  { key: 'autoReact', label: 'Auto React' },
  { key: 'autoTyping', label: 'Auto Typing' },
  { key: 'awayEnabled', label: 'Away Message' },
  { key: 'afk', label: 'AFK' },
  { key: 'recording', label: 'Recording Status' },
  { key: 'chatbot', label: 'Chatbot' },
  { key: 'antiSpam', label: 'Anti Spam' },
];

// ---- GROUP settings (admin ke liye) ----
// Boolean: On/Off. Mode wali: Off / Delete / Warn / Kick (store mein false | 'delete' | 'warn' | 'kick')
const GROUP_TOGGLES = [
  { key: 'welcomeOn', label: 'Welcome message' },
  { key: 'goodbyeOn', label: 'Goodbye message' },
];
const GROUP_MODES = [
  { key: 'antilink', label: 'Antilink' },
  { key: 'antivoice', label: 'Antivoice' },
  { key: 'antisticker', label: 'Antisticker' },
  { key: 'antivideo', label: 'Antivideo' },
  { key: 'antipic', label: 'Antipic' },
  { key: 'antigcstatus', label: 'Anti Group-Status' },
  { key: 'antimention', label: 'Anti Mention' },
];
const TOGGLE_MAP = { On: true, Off: false };
const MODE_MAP = { Off: false, Delete: 'delete', Warn: 'warn', Kick: 'kick' };

const ON_ANSWER = 'On';
const OFF_ANSWER = 'Off';

const PREFIX = 'panelpoll:';
const memCache = new Map(); // fast-path, pollId -> { botNumber, settingKey, content }

async function saveRecord(id, record) {
  memCache.set(id, record);
  if (!store.collection) return;
  try {
    await store.collection.updateOne(
      { _id: `${PREFIX}${id}` },
      {
        $set: {
          botNumber: record.botNumber,
          settingKey: record.settingKey,
          scope: record.scope || 'self',
          groupId: record.groupId || null,
          groupIds: record.groupIds || null,
          chat: record.chat || null,
          optionMap: record.optionMap || null,
          content: JSON.parse(JSON.stringify(record.content, BufferJSON.replacer)),
          at: Date.now(),
        },
      },
      { upsert: true }
    );
  } catch (e) { console.error('[PANEL-DEBUG] saveRecord mongo failed:', e.message); }
}

async function loadRecord(id) {
  if (memCache.has(id)) return memCache.get(id);
  if (!store.collection) return null;
  try {
    const doc = await store.collection.findOne({ _id: `${PREFIX}${id}` });
    if (!doc) return null;
    const record = {
      botNumber: doc.botNumber,
      settingKey: doc.settingKey,
      scope: doc.scope || 'self',
      groupId: doc.groupId || null,
      groupIds: doc.groupIds || (doc.groupId ? [doc.groupId] : null),
      chat: doc.chat || null,
      optionMap: doc.optionMap || null,
      content: JSON.parse(JSON.stringify(doc.content), BufferJSON.reviver),
    };
    memCache.set(id, record);
    return record;
  } catch (e) { console.error('[PANEL-DEBUG] loadRecord mongo failed:', e.message); return null; }
}

/** Instance settings mein already kaunsi question-polls bhej chuke hain (settingKey -> poll key) */
async function getExistingPollKeys(botNumber) {
  const settings = await store.getInstanceSettings(botNumber);
  return settings.panelPollKeys || {};
}

/**
 * Jo question-polls abhi tak nahi bheji gayin unhe bhejta hai (onlyMissing=true, default) —
 * ya sab ko bilkul fresh bhejta hai (onlyMissing=false, ".panel new" ke liye).
 * Returns: { sent: number, alreadyHad: number }
 */
async function sendSelfPolls(sock, botNumber, jid, { onlyMissing = true } = {}) {
  const existing = onlyMissing ? await getExistingPollKeys(botNumber) : {};
  const newKeys = { ...existing };
  let sent = 0;
  let alreadyHad = 0;

  for (const { key, label } of SELF_TOGGLES) {
    if (onlyMissing && existing[key]) { alreadyHad++; continue; }

    const res = await sock.sendMessage(jid, {
      poll: {
        name: `${label} — on rakhna hai ya off?`,
        values: [ON_ANSWER, OFF_ANSWER],
        selectableCount: 1,
      },
    });

    const id = res?.key?.id;
    if (!id) {
      console.warn(`[PANEL-DEBUG] poll "${label}" send hui lekin message id nahi mila, vote tracking nahi hogi`);
      continue;
    }
    await saveRecord(id, { botNumber, settingKey: key, content: res.message });
    newKeys[key] = { id, remoteJid: res.key.remoteJid, fromMe: !!res.key.fromMe };
    sent++;
  }

  if (sent) await store.setInstanceSettings(botNumber, { panelPollKeys: newKeys });
  console.log(`[PANEL-DEBUG] self polls: ${sent} nayi bheji, ${alreadyHad} pehle se maujood thin`);
  return { sent, alreadyHad };
}

/**
 * Ek ya kai groups ke liye settings-polls bhejta hai (chatJid = jahan poll jayegi: owner ki self-chat ya admin ki apni DM).
 * groupIds = group jid ya jid ki list. Ek vote sab chune hue groups par lagta hai (bot admin na ho to anti-* wale skip).
 * labelText = poll ke sawal ke shuru mein "[...]" (maslan "Group 1,3,7" ya group ka naam).
 * onlyMissing=true: wahi groups-ka-set isi chat mein pehle bheja ja chuka ho to dobara nahi banata.
 * Returns: { sent, alreadyHad }
 */
async function sendGroupPolls(sock, botNumber, chatJid, groupIds, labelText, { onlyMissing = true } = {}) {
  const ids = [...new Set([].concat(groupIds || []).filter(Boolean))].sort();
  if (!ids.length) throw new Error('Koi group select nahi hua');
  const safe = (j) => String(j || '').split('@')[0].split(':')[0].replace(/[^A-Za-z0-9_-]/g, '_');
  const setHash = require('crypto').createHash('md5').update(ids.join(',')).digest('hex').slice(0, 10);
  const slot = `${setHash}__${safe(chatJid)}`; // Mongo field-name mein '.' na ho
  const settings = await store.getInstanceSettings(botNumber);
  const all = { ...(settings.panelGroupPollKeys || {}) };
  const existing = onlyMissing ? (all[slot] || {}) : {};
  const mine = { ...existing };
  const prefix = labelText ? `[${String(labelText).slice(0, 40)}] ` : '';
  let sent = 0;
  let alreadyHad = 0;

  const jobs = [
    ...GROUP_TOGGLES.map((t) => ({ ...t, values: ['On', 'Off'], map: TOGGLE_MAP, q: `${t.label} — on ya off?` })),
    ...GROUP_MODES.map((t) => ({ ...t, values: ['Off', 'Delete', 'Warn', 'Kick'], map: MODE_MAP, q: `${t.label} — kya karein?` })),
  ];
  for (const job of jobs) {
    if (onlyMissing && existing[job.key]) { alreadyHad++; continue; }
    const res = await sock.sendMessage(chatJid, { poll: { name: `${prefix}${job.q}`, values: job.values, selectableCount: 1 } });
    const id = res?.key?.id;
    if (!id) { console.warn(`[PANEL-DEBUG] group poll "${job.label}" send hui lekin message id nahi mila`); continue; }
    await saveRecord(id, { botNumber, settingKey: job.key, scope: 'group', groupId: ids[0], groupIds: ids, chat: chatJid, optionMap: job.map, content: res.message });
    mine[job.key] = { id, remoteJid: res.key.remoteJid };
    sent++;
  }
  if (sent) { all[slot] = mine; await store.setInstanceSettings(botNumber, { panelGroupPollKeys: all }); }
  console.log(`[PANEL-DEBUG] group polls (${ids.length} group) -> ${chatJid}: ${sent} nayi, ${alreadyHad} pehle se thin`);
  return { sent, alreadyHad };
}

function addJidCandidate(out, jid) {
  if (!jid || typeof jid !== 'string') return;
  const norm = jidNormalizedUser(jid);
  if (norm && !out.includes(norm)) out.push(norm);
  if (!out.includes(jid)) out.push(jid);
}

// LID aur PN dono addressing ke liye creator/voter JID candidates banate hain
function buildJidCandidates(sock, msgKey, botNumber) {
  const digits = String(botNumber || '').replace(/[^0-9]/g, '');
  const mePn = sock?.user?.id ? jidNormalizedUser(sock.user.id) : (digits ? `${digits}@s.whatsapp.net` : '');
  const meLid = sock?.user?.lid ? jidNormalizedUser(sock.user.lid) : '';
  const out = [];

  if (msgKey?.fromMe) {
    addJidCandidate(out, mePn);
    addJidCandidate(out, meLid);
    addJidCandidate(out, sock?.user?.id);
    addJidCandidate(out, sock?.user?.lid);
    if (digits) addJidCandidate(out, `${digits}@s.whatsapp.net`);
  }

  // Baileys getKeyAuthor order + alt fields (PN aur LID dono)
  if (mePn) addJidCandidate(out, getKeyAuthor(msgKey, mePn));
  if (meLid) addJidCandidate(out, getKeyAuthor(msgKey, meLid));
  addJidCandidate(out, msgKey?.participantAlt);
  addJidCandidate(out, msgKey?.remoteJidAlt);
  addJidCandidate(out, msgKey?.participant);
  addJidCandidate(out, msgKey?.remoteJid);

  if (!msgKey?.fromMe) {
    addJidCandidate(out, mePn);
    addJidCandidate(out, meLid);
    if (digits) addJidCandidate(out, `${digits}@s.whatsapp.net`);
  }
  return out;
}

// Baileys 7.0.2 mein process-message.js ka pollUpdateMessage decrypt path commented-out hai,
// isliye vote.encPayload/encIv khud decryptPollVote se kholna zaroori hai.
function tryDecryptVote(vote, { pollKey, msgKey, pollEncKey, sock, botNumber }) {
  if (!vote) return null;
  if (Array.isArray(vote.selectedOptions)) return vote; // pehle se decrypted (e.g. messages.update se)
  if (!vote.encPayload || !vote.encIv) {
    console.warn(`[PANEL-DEBUG] vote mein na selectedOptions hain na encPayload/encIv (id=${pollKey?.id})`);
    return null;
  }
  if (!pollEncKey) {
    console.warn(`[PANEL-DEBUG] pollEncKey (messageSecret) nahi mila (id=${pollKey?.id}) — decrypt nahi ho sakta`);
    return null;
  }

  const creators = buildJidCandidates(sock, pollKey, botNumber);
  const voters = buildJidCandidates(sock, msgKey, botNumber);
  const encVote = { encPayload: Buffer.from(vote.encPayload), encIv: Buffer.from(vote.encIv) };
  const secretBuf = Buffer.from(pollEncKey);
  let lastErr = null;

  for (const pollCreatorJid of creators) {
    for (const voterJid of voters) {
      try {
        const decoded = decryptPollVote(encVote, {
          pollCreatorJid,
          pollMsgId: pollKey.id,
          pollEncKey: secretBuf,
          voterJid,
        });
        console.log(`[PANEL-DEBUG] vote decrypted id=${pollKey.id} creator=${pollCreatorJid} voter=${voterJid}`);
        return decoded;
      } catch (e) {
        lastErr = e;
      }
    }
  }
  console.warn(`[PANEL-DEBUG] decryptPollVote sab combos (${creators.length}x${voters.length}) par fail (id=${pollKey?.id}): ${lastErr?.message}`);
  return null;
}

function resolveMeId(sock, botNumber) {
  if (sock?.user?.id) return jidNormalizedUser(sock.user.id);
  const digits = String(botNumber || '').replace(/[^0-9]/g, '');
  return digits ? `${digits}@s.whatsapp.net` : 'me';
}

// Group poll ka vote: chune hue SAB groups par lagta hai.
//  - voter bot ka owner (apne phone se) ho to har group; koi aur ho to sirf wahi groups jahan wo khud admin hai
//  - anti-* settings sirf un groups mein jahan BOT admin hai (baqi skip, summary mein bata diya jata hai)
//  - welcome/goodbye ke liye bot ka admin hona zaroori nahi
async function applyGroupVote(record, aggregated, logTag, sock, voterKey) {
  const ids = (record.groupIds && record.groupIds.length) ? record.groupIds : [record.groupId].filter(Boolean);
  console.log(`[PANEL-DEBUG] ${logTag} (${ids.length} group) aggregated:`, JSON.stringify(aggregated).slice(0, 300));
  const picked = (aggregated || []).find((o) => o && Array.isArray(o.voters) && o.voters.length);
  if (!picked) { console.warn(`[PANEL-DEBUG] ${logTag}: group vote mein koi option select nahi mila`); return; }
  const map = record.optionMap || {};
  if (!Object.prototype.hasOwnProperty.call(map, picked.name)) { console.warn(`[PANEL-DEBUG] ${logTag}: option "${picked.name}" map mein nahi`); return; }
  if (!sock) { console.warn(`[PANEL-DEBUG] ${logTag}: sock nahi mila, group vote lag nahi sakta`); return; }

  const value = map[picked.name];
  const needsBotAdmin = !['welcomeOn', 'goodbyeOn'].includes(record.settingKey);
  const fromMe = !!voterKey?.fromMe; // bot ke apne phone se vote = owner
  const voter = voterKey ? { key: { participant: voterKey.participant || voterKey.remoteJid, participantAlt: voterKey.participantAlt || voterKey.remoteJidAlt } } : null;
  const { getGroupMeta } = require('./groupMeta');
  const { senderIsAdmin, botIsAdmin } = require('./groupUtil');

  const done = [], noBot = [], noVoter = [], noInfo = [];
  for (const gid of ids) {
    let meta = null;
    try { meta = await getGroupMeta(sock, gid); } catch (e) { /* neeche noInfo */ }
    const name = String(meta?.subject || gid).slice(0, 28);
    if (!meta) { noInfo.push(name); continue; }
    const parts = meta.participants || [];
    if (!fromMe && !(voter && senderIsAdmin(parts, voter))) { noVoter.push(name); continue; }
    if (needsBotAdmin && !botIsAdmin(parts, sock)) { noBot.push(name); continue; }
    await store.setGroupSettings(gid, { [record.settingKey]: value });
    done.push(name);
  }
  console.log(`[PANEL-DEBUG] group vote ${record.settingKey}=${JSON.stringify(value)}: lag gaya ${done.length}, bot admin nahi ${noBot.length}, voter admin nahi ${noVoter.length}, info nahi ${noInfo.length}`);

  // Owner ko chhota summary (sirf private chat mein, group mein spam nahi)
  const chat = record.chat;
  if (chat && !String(chat).endsWith('@g.us')) {
    const label = (GROUP_TOGGLES.concat(GROUP_MODES).find((x) => x.key === record.settingKey) || {}).label || record.settingKey;
    const list = (arr) => arr.slice(0, 6).join(', ') + (arr.length > 6 ? ` +${arr.length - 6}` : '');
    const lines = [`${done.length ? '✅' : '⚠️'} ${label} = ${String(picked.name).toUpperCase()}`];
    if (done.length) lines.push(`• Lag gaya (${done.length}): ${list(done)}`);
    if (noBot.length) lines.push(`• Skip — bot admin nahi (${noBot.length}): ${list(noBot)}`);
    if (noVoter.length) lines.push(`• Skip — aap admin nahi (${noVoter.length}): ${list(noVoter)}`);
    if (noInfo.length) lines.push(`• Skip — group ki info nahi mili (${noInfo.length}): ${list(noInfo)}`);
    try { await sock.sendMessage(chat, { text: lines.join('\n') }); } catch (e) { /* summary na jaye to bhi setting lag chuki */ }
  }
}

async function applyVote(record, aggregated, logTag, sock = null, voterKey = null) {
  if (record.scope === 'group') return applyGroupVote(record, aggregated, logTag, sock, voterKey);
  console.log(`[PANEL-DEBUG] ${logTag} aggregated:`, JSON.stringify(aggregated).slice(0, 300));
  const voterDigits = String(record.botNumber).replace(/[^0-9]/g, '');
  const lidDigits = sock?.user?.lid ? String(sock.user.lid).split('@')[0].split(':')[0].replace(/[^0-9]/g, '') : '';
  const matchesSelf = (v) => {
    const d = String(v || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
    return (voterDigits && (d === voterDigits || d.startsWith(voterDigits))) || (lidDigits && d === lidDigits);
  };
  const onOpt = (aggregated || []).find((o) => o.name === ON_ANSWER);
  const offOpt = (aggregated || []).find((o) => o.name === OFF_ANSWER);
  const votedOn = (onOpt?.voters || []).some(matchesSelf);
  const votedOff = (offOpt?.voters || []).some(matchesSelf);
  if (!votedOn && !votedOff) {
    console.warn(`[PANEL-DEBUG] ${logTag}: vote aaya lekin na On na Off mein voter mila`);
    return;
  }
  await store.setInstanceSettings(record.botNumber, { [record.settingKey]: votedOn });
  console.log(`[PANEL-DEBUG] applied for +${record.botNumber}: ${record.settingKey}=${votedOn}`);
}

/**
 * Asal vote-delivery path: self-chat mein poll-vote ek NAYA message hai (messages.upsert se,
 * bilkul reaction jaisa), messages.update se nahi. bot.js ke handleOne() se call hota hai
 * jab msg.message.pollUpdateMessage mile.
 * Purana 2-arg call (getMessage, msg) aur naya 3-arg call (sock, getMessage, msg) dono support hain.
 */
async function handleIncomingPollVote(sockOrGetMessage, getMessageOrMsg, maybeMsg) {
  let sock = sockOrGetMessage;
  let getMessage = getMessageOrMsg;
  let msg = maybeMsg;
  if (typeof sockOrGetMessage === 'function') {
    sock = null;
    getMessage = sockOrGetMessage;
    msg = getMessageOrMsg;
  }
  try {
    const normIncoming = normalizeMessageContent(msg?.message);
    const voteMsg = normIncoming?.pollUpdateMessage || msg?.message?.pollUpdateMessage;
    if (!voteMsg) return false;
    const pollKey = voteMsg.pollCreationMessageKey;
    if (!pollKey?.id) { console.warn('[PANEL-DEBUG] pollUpdateMessage mein pollCreationMessageKey nahi mila'); return true; }

    const record = await loadRecord(pollKey.id);
    if (!record) {
      console.log(`[PANEL-DEBUG] incoming vote kisi aur poll ke liye hai (id=${pollKey.id}), ignore`);
      return true;
    }
    const pollContent = record.content || (typeof getMessage === 'function' ? await getMessage(pollKey) : null);
    if (!pollContent) {
      console.warn(`[PANEL-DEBUG] poll ka original content nahi mila (id=${pollKey.id}) — vote process nahi ho saka`);
      return true;
    }

    // Baileys getAggregateVotesInPollMessage ko seedha proto.Message content chahiye ({ key, message } wrapper nahi),
    // aur meId dena zaroori hai warna fromMe voter 'me' ban jata hai aur digits check fail hota hai.
    const normalizedPoll = normalizeMessageContent(pollContent) || pollContent;
    const pollEncKey = pollContent?.messageContextInfo?.messageSecret || normalizedPoll?.messageContextInfo?.messageSecret;
    const decryptedVote = tryDecryptVote(voteMsg.vote, {
      pollKey,
      msgKey: msg.key,
      pollEncKey,
      sock,
      botNumber: record.botNumber,
    });
    if (!decryptedVote) return true;

    const meId = resolveMeId(sock, record.botNumber);
    const aggregated = getAggregateVotesInPollMessage({
      message: normalizedPoll,
      pollUpdates: [{ pollUpdateMessageKey: msg.key, vote: decryptedVote }],
    }, meId);
    await applyVote(record, aggregated, `incoming vote id=${pollKey.id} (${record.settingKey})`, sock, msg.key);
    return true;
  } catch (e) {
    console.error('[PANEL-DEBUG] handleIncomingPollVote failed:', e.message);
    return true;
  }
}

/** Backup path (defense-in-depth) — kabhi messages.update se bhi pollUpdates aa sakta hai */
async function handlePollUpdate(sock, getMessage, key, update) {
  try {
    if (!update?.pollUpdates?.length) return;
    const record = await loadRecord(key.id);
    if (!record) return;
    const pollContent = record.content || (typeof getMessage === 'function' ? await getMessage(key) : null);
    if (!pollContent) return;

    const normalizedPoll = normalizeMessageContent(pollContent) || pollContent;
    const pollEncKey = pollContent?.messageContextInfo?.messageSecret || normalizedPoll?.messageContextInfo?.messageSecret;
    const decodedUpdates = [];
    for (const u of update.pollUpdates) {
      const dec = tryDecryptVote(u.vote, {
        pollKey: key,
        msgKey: u.pollUpdateMessageKey || key,
        pollEncKey,
        sock,
        botNumber: record.botNumber,
      });
      if (dec) decodedUpdates.push({ ...u, vote: dec });
    }
    if (!decodedUpdates.length) return;

    const meId = resolveMeId(sock, record.botNumber);
    const aggregated = getAggregateVotesInPollMessage({
      message: normalizedPoll,
      pollUpdates: decodedUpdates,
    }, meId);
    await applyVote(record, aggregated, `messages.update id=${key.id} (${record.settingKey})`, sock, decodedUpdates[0]?.pollUpdateMessageKey || null);
  } catch (e) {
    console.error('[PANEL-DEBUG] handlePollUpdate failed:', e.message);
  }
}

/** Baileys ke getMessage callback ke liye fallback (agar RAM sentCache mein na ho ya restart ke baad) */
async function getPollContent(key) {
  if (!key?.id) return undefined;
  const rec = await loadRecord(key.id);
  return rec?.content || undefined;
}

module.exports = {
  SELF_TOGGLES,
  GROUP_TOGGLES,
  GROUP_MODES,
  sendSelfPolls,
  sendGroupPolls,
  handlePollUpdate,
  handleIncomingPollVote,
  getExistingPollKeys,
  getPollContent,
};
