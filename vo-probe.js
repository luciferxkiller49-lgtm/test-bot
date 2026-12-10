// vo-probe.js - bot ke code se bilkul alag, chhoti si test script.
// Maqsad: ek saaf Baileys connection par view-once ka asal content aata hai ya sirf khaali stub.
//
// Chalane ka tareeqa (pehle zip/repo ke root mein, jahan node_modules hai):
//   PROBE_NUMBER=923147609290 node vo-probe.js
// Pairing code screen par aayega -> phone: Linked Devices -> "Link with phone number" -> code daalein.
// Phir kisi se naya view-once bhejwayein (DM mein). Script har aane wale message ka haal print karegi.
//
// Variables (sab optional):
//   PROBE_BROWSER = ubuntu (default) | macos | windows
//   PROBE_VERSION = default (Baileys ka bundled) | list (fetchLatestBaileysVersion) | web (fetchLatestWaWebVersion) | a.b.c
//   PROBE_DIR     = auth folder (default ./probe_auth)
const baileys = require('@whiskeysockets/baileys');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers, downloadMediaMessage } = baileys;
const pino = require('pino');
const fs = require('fs');
const path = require('path');

const NUMBER = String(process.env.PROBE_NUMBER || '').replace(/[^0-9]/g, '');
if (!NUMBER) { console.error('PROBE_NUMBER=92xxxxxxxxxx zaroor dein'); process.exit(1); }
const DIR = process.env.PROBE_DIR || './probe_auth';
const BR = String(process.env.PROBE_BROWSER || 'ubuntu').toLowerCase();
const VM = String(process.env.PROBE_VERSION || 'default').toLowerCase();

function browser() {
  if (BR === 'macos') return Browsers.macOS('Safari');
  if (BR === 'windows') return Browsers.windows('Chrome');
  return Browsers.ubuntu('Chrome');
}
async function version() {
  if (VM === 'default') return undefined;
  if (VM === 'list') return (await baileys.fetchLatestBaileysVersion()).version;
  if (VM === 'web') return (await baileys.fetchLatestWaWebVersion({})).version;
  if (/^\d+[.,]\d+[.,]\d+$/.test(VM)) return VM.split(/[.,]/).map(Number);
  return undefined;
}

// view-once ko har tarah se pehchano (wrapper, per-media flag, key flag)
function inspect(m) {
  const msg = m.message;
  if (!msg) return { stub: true, note: 'message khaali (stub)', isViewOnceKey: m.key?.isViewOnce ?? m.isViewOnce };
  const keys = Object.keys(msg);
  const wrap = msg.viewOnceMessageV2 || msg.viewOnceMessageV2Extension || msg.viewOnceMessage;
  const inner = wrap ? wrap.message : msg;
  const type = Object.keys(inner || {}).find((k) => /(image|video|audio)Message$/.test(k));
  const media = type ? inner[type] : null;
  return {
    stub: false,
    keys,
    wrapped: !!wrap,
    mediaType: type || null,
    viewOnceFlag: !!media?.viewOnce,
    hasUrl: !!(media && (media.url || media.directPath)),
    hasMediaKey: !!(media && media.mediaKey),
    isViewOnceKey: m.key?.isViewOnce ?? m.isViewOnce,
  };
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(DIR);
  const v = await version();
  console.log(`[PROBE] baileys=${require('@whiskeysockets/baileys/package.json').version} browser=${BR} version=${v ? v.join('.') : 'bundled default'}`);
  const sock = makeWASocket({
    ...(v ? { version: v } : {}),
    auth: state,
    browser: browser(),
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    syncFullHistory: false,
  });
  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try { const code = await sock.requestPairingCode(NUMBER); console.log(`\n[PROBE] PAIRING CODE: ${code}\n`); }
      catch (e) { console.error('[PROBE] pairing code nahi bana:', e.message); }
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log('[PROBE] connected. Ab naya view-once bhejwayein...');
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log(`[PROBE] connection closed (${code})`);
      if (code === DisconnectReason.loggedOut) { console.log('[PROBE] logged out - script band.'); process.exit(0); }
      start().catch((e) => console.error('[PROBE] restart fail:', e.message));
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const m of messages) {
      const i = inspect(m);
      const jid = m.key?.remoteJid;
      if (jid === 'status@broadcast' || String(jid).endsWith('@newsletter')) continue;
      const interesting = i.stub || i.wrapped || i.viewOnceFlag || i.isViewOnceKey;
      if (!interesting) continue; // sirf view-once jaisi cheezein dikhao
      console.log(`[PROBE] ${type} id=${m.key.id} from=${jid} fromMe=${!!m.key.fromMe} ->`, JSON.stringify(i));
      if (!i.stub && i.hasMediaKey && i.hasUrl) {
        try {
          const buf = await downloadMediaMessage(m, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage });
          const f = path.join(process.cwd(), `probe_${m.key.id}.${i.mediaType === 'videoMessage' ? 'mp4' : i.mediaType === 'audioMessage' ? 'ogg' : 'jpg'}`);
          fs.writeFileSync(f, buf);
          console.log(`[PROBE] DOWNLOAD OK (${buf.length} bytes) -> ${f}`);
        } catch (e) { console.log('[PROBE] download fail:', e.message); }
      }
    }
  });
}
start().catch((e) => { console.error(e); process.exit(1); });
