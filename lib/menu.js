const { SIGNATURE } = require('./signature');
// Bot ka menu: video + (Read more ke peeche chhupa hua) menu text + voice note
const fs = require('fs');
const path = require('path');
const config = require('../config');
const store = require('./store');
const { getMainChannel, channelContext } = require('./channel');
const { sendCachedMedia } = require('./mediaCache');

const ASSETS = path.join(__dirname, '..', 'assets');
const VIDEO_PATH = path.join(ASSETS, 'menu-video.mp4');
const THUMB_PATH = path.join(ASSETS, 'menu-video-thumb.jpg');
const VOICE_PATH = path.join(ASSETS, 'menu-voice.ogg');
// Video / voice ki lambai (seconds) — file badlein to ye bhi badal dein
const VIDEO_SECONDS = 105;
const VOICE_SECONDS = 35;

const READ_MORE = '\u200e'.repeat(4001);

// Math-bold unicode: A-Z a-z 0-9
function mb(str) {
  return Array.from(String(str)).map((ch) => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x1d400 + (c - 65));
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x1d41a + (c - 97));
    if (c >= 48 && c <= 57) return String.fromCodePoint(0x1d7ce + (c - 48));
    return ch;
  }).join('');
}

const LABELS = { general: 'MAIN', downloader: 'DOWNLOAD', ownerself: 'OWNER', hack: 'HACK' };
const ORDER = ['MAIN', 'ISLAMIC', 'DOWNLOAD', 'GROUP', 'OWNER', 'MODERATION', 'SETTINGS', 'AI', 'UTILITY', 'FUN', 'MEDIA', 'MISC', 'HACK'];
const NO_SUFFIX = new Set(['MODERATION', 'UTILITY']); // in ke title ke aage "MENU" nahi likha jata

// Sans-bold unicode (𝗔𝗕𝗖 𝗮𝗯𝗰 𝟬𝟭𝟮): Style C ke titles ke liye
function mbs(str) {
  return Array.from(String(str)).map((ch) => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x1d5d4 + (c - 65));
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x1d5ee + (c - 97));
    if (c >= 48 && c <= 57) return String.fromCodePoint(0x1d7ec + (c - 48));
    return ch;
  }).join('');
}

// Unicode (math-bold) ke har akshar ke 2 UTF-16 units hote hain, is liye lambai code-points se naapte hain
const cpLen = (str) => Array.from(String(str)).length;

// Commands ko ek line mein 2-2 karke pack karta hai (lambi line ho to akela), taake menu chhota aur saaf rahe
function packCells(cells, maxLen = 30) {
  const lines = [];
  let cur = '';
  for (const cell of cells) {
    if (!cur) cur = cell;
    else if (cpLen(`${cur}  ${cell}`) <= maxLen) cur = `${cur}  ${cell}`;
    else { lines.push(cur); cur = cell; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// MENU STYLE C ("Tech Box"). Bismillah ki line hatani ho to Config Var: MENU_BISMILLAH=0
function buildMenuText({ commands, ownerName, mode, prefix, channelUrl }) {
  const pfx = prefix || '.';
  const cats = {};
  for (const c of commands) {
    const key = LABELS[c.category] || String(c.category || 'misc').toUpperCase();
    (cats[key] = cats[key] || []).push(c.name);
  }
  const keys = Object.keys(cats).sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  // Ye hissa dikhta hai; iske baad "Read more"
  const headLines = [];
  if (process.env.MENU_BISMILLAH !== '0') headLines.push('بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ', '');
  headLines.push(
    `┌─〔 ${mbs(process.env.BOT_NAME || 'NAEEM-MD')} 〕─┐`,
    `│ ◈ Owner  : ${ownerName}`,
    `│ ◈ Mode   : ${String(mode).toUpperCase()}`,
    `│ ◈ Prefix : ${pfx}`,
    `│ ◈ Cmds   : ${commands.length}`,
    '└──────────────',
  );
  const head = headLines.join('\n');

  const body = [''];
  for (const k of keys) {
    body.push(`┌─〔 ${mbs(k)} 〕`);
    for (const line of packCells(cats[k].map((name) => `⌁ ${pfx}${mb(name)}`))) body.push(`│ ${line}`);
    if (k === 'HACK') body.push(`│ ⚠ ${mb('PRANK ONLY')}`);
    body.push('└──────────────', '');
  }
  // Channel ka link ab menu text mein nahi (channel ka "forwarded" tag sendMenu mein lagta hai), footer wahi signature hai
  body.push(SIGNATURE);

  return { head, body: body.join('\n'), full: `${head}\n${READ_MORE}\n${body.join('\n')}` };
}

async function sendMenu(ctx) {
  const { sock, from, msg, botNumber } = ctx;
  const registry = require('./loadCommands');
  const s = await store.getInstanceSettings(botNumber);
  const t = buildMenuText({
    commands: registry.getAll(),
    ownerName: s.ownerName || config.OWNER_NAME,
    mode: s.mode || 'private',
    prefix: s.prefix || config.DEFAULT_PREFIX,
  });
  const contextInfo = await channelContext(sock);
  const plainText = (text) => sock.sendMessage(from, { text, __noSign: true }, { quoted: msg });

  const custom = await store.getMenuMedia(botNumber).catch(() => null);
  if (custom && custom.data) {
    // setbotdp se is bot ka apna menu media
    const buf = Buffer.from(custom.data, 'base64');
    const payload = custom.type === 'video'
      ? { video: buf, mimetype: custom.mimetype || 'video/mp4', caption: t.full }
      : { image: buf, mimetype: custom.mimetype || 'image/jpeg', caption: t.full };
    try { await sock.sendMessage(from, { ...payload, contextInfo }, { quoted: msg }); }
    catch (e) { console.error('[MENU] custom media failed:', e.message); await plainText(t.full); }
  } else if (fs.existsSync(VIDEO_PATH)) {
    const payload = { video: { url: VIDEO_PATH }, mimetype: 'video/mp4', seconds: VIDEO_SECONDS };
    if (fs.existsSync(THUMB_PATH)) payload.jpegThumbnail = fs.readFileSync(THUMB_PATH);
    try {
      await sendCachedMedia(sock, from, 'video', 'menu-video', payload, { caption: t.full, contextInfo, quoted: msg });
    } catch (err) {
      console.error('[MENU] video+caption failed, sending split:', err.message);
      try {
        await sendCachedMedia(sock, from, 'video', 'menu-video', payload, { caption: t.head, contextInfo, quoted: msg });
        await plainText(t.body);
      } catch (e2) {
        await plainText(t.full);
      }
    }
  } else {
    await plainText(t.full);
  }

  if (fs.existsSync(VOICE_PATH)) {
    try {
      await sendCachedMedia(sock, from, 'audio', 'menu-voice',
        { audio: { url: VOICE_PATH }, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds: VOICE_SECONDS }, {});
    } catch (err) {
      console.error('[MENU] voice failed:', err.message);
    }
  }
}

module.exports = { sendMenu, buildMenuText, mb, mbs };
