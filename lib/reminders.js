const crypto = require('crypto');
const store = require('./store');
const { userPart } = require('./jid');

const PREFIX = 'remind:';
const MAX_DURATION_MS = 24 * 60 * 60 * 1000; // zyada se zyada 24 ghante
const MAX_PER_USER = 5;

const activeTimers = new Map(); // doc._id -> Timeout
const latestSocks = new Map();  // botNumber -> latest connected sock

function parseDurationMs(token) {
  const m = /^(\d+(?:\.\d+)?)([mh])$/i.exec(String(token || '').trim());
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unitMs = m[2].toLowerCase() === 'h' ? 3600000 : 60000;
  const ms = Math.round(val * unitMs);
  if (ms < 1000 || ms > MAX_DURATION_MS) return null;
  return ms;
}

async function deliverReminder(doc) {
  activeTimers.delete(doc._id);
  if (store.collection) {
    await store.collection.deleteOne({ _id: doc._id }).catch((e) => {
      console.error('[REMIND] delete failed:', e.message);
    });
  }
  const sock = latestSocks.get(doc.botNumber);
  if (!sock) return false;
  const tag = userPart(doc.userJid);
  const text = `⏰ *Reminder*${tag ? ` @${tag}` : ''}\n${doc.text}`;
  try {
    await sock.sendMessage(doc.chatJid, {
      text,
      ...(doc.userJid ? { mentions: [doc.userJid] } : {}),
    });
    return true;
  } catch (e) {
    console.error('[REMIND] send failed:', e.message);
    return false;
  }
}

function scheduleTimer(doc) {
  if (activeTimers.has(doc._id)) clearTimeout(activeTimers.get(doc._id));
  const delay = Math.max(0, doc.dueAt - Date.now());
  const t = setTimeout(() => {
    deliverReminder(doc).catch((e) => console.error('[REMIND] deliver error:', e.message));
  }, delay);
  activeTimers.set(doc._id, t);
}

async function countUserReminders(botNumber, userJid) {
  const userDigits = userPart(userJid);
  if (!store.collection) return 0;
  const docs = await store.collection
    .find({ _id: { $regex: `^${PREFIX}${botNumber}:` } })
    .toArray();
  return docs.filter((d) => userPart(d.userJid) === userDigits).length;
}

async function createReminder(sock, { botNumber, chatJid, userJid, text, delayMs }) {
  if (sock && botNumber) latestSocks.set(botNumber, sock);
  const count = await countUserReminders(botNumber, userJid);
  if (count >= MAX_PER_USER) {
    const err = new Error(`Max ${MAX_PER_USER} active reminders per user allowed.`);
    err.code = 'REMIND_CAP';
    throw err;
  }
  const id = crypto.randomBytes(6).toString('hex');
  const doc = {
    _id: `${PREFIX}${botNumber}:${id}`,
    kind: 'reminder',
    botNumber,
    chatJid,
    userJid,
    text,
    dueAt: Date.now() + delayMs,
    createdAt: Date.now(),
  };
  if (store.collection) {
    await store.collection.updateOne({ _id: doc._id }, { $set: doc }, { upsert: true });
  }
  scheduleTimer(doc);
  return doc;
}

// Bot connect/reconnect par Mongo se purane bache hue reminders dobara chalana (Heroku daily restart ke liye)
async function rehydrate(sock, botNumber) {
  if (sock && botNumber) latestSocks.set(botNumber, sock);
  if (!store.collection || !botNumber) return 0;
  try {
    const docs = await store.collection
      .find({ _id: { $regex: `^${PREFIX}${botNumber}:` } })
      .toArray();
    for (const doc of docs) {
      if (doc.dueAt <= Date.now()) {
        await deliverReminder(doc);
      } else {
        scheduleTimer(doc);
      }
    }
    return docs.length;
  } catch (e) {
    console.error('[REMIND] rehydrate failed:', e.message);
    return 0;
  }
}

function clearAllTimers() {
  for (const t of activeTimers.values()) clearTimeout(t);
  activeTimers.clear();
}

module.exports = {
  PREFIX,
  MAX_DURATION_MS,
  MAX_PER_USER,
  parseDurationMs,
  createReminder,
  rehydrate,
  deliverReminder,
  clearAllTimers,
};
