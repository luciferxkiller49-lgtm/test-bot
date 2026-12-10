const config = require('../config');
const { channelContext } = require('../lib/channel');
const fs = require('fs');
const path = require('path');
const { sendCachedMedia } = require('../lib/mediaCache');
const { SIGNATURE } = require('../lib/signature');
const { mbs } = require('../lib/menu');

// Ping ki picture: assets/ping.jpg (ya .jpeg/.png/.webp) rakh dein — file na ho to ping sirf text mein jata hai.
const PING_IMAGE_NAMES = ['ping.jpg', 'ping.jpeg', 'ping.png', 'ping.webp'];
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
function findPingImage() {
  for (const n of PING_IMAGE_NAMES) {
    const p = path.join(__dirname, '..', 'assets', n);
    try { const st = fs.statSync(p); if (st.isFile()) return { path: p, mtime: st.mtimeMs, mimetype: MIME[path.extname(n)] }; } catch (e) { /* agli try */ }
  }
  return null;
}
function fmtUptime(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`;
}

const commands = [
  {
    name: 'ping',
    aliases: ['p', 'speed'],
    description: 'Check bot response latency and server status',
    category: 'general',
    async execute(ctx) {
      // Speed = WhatsApp server tak ek halke message (reaction) ka asal round-trip
      const t0 = Date.now();
      await ctx.react('⚡');
      const latency = Date.now() - t0;
      const mem = Math.round(process.memoryUsage().rss / 1048576);

      const lines = [
        `┌─〔 ⚡ ${mbs('PONG')} 〕`,
        `│ ◈ Speed  : ${latency} ms`,
        `│ ◈ Server : #${config.APP_ID}`,
        `│ ◈ Uptime : ${fmtUptime(process.uptime())}`,
        `│ ◈ RAM    : ${mem} MB`,
        '└──────────────',
      ];
      const text = lines.join('\n');

      // Menu ki tarah channel ka "forwarded" tag. Lookup time-limited hai, isliye ye jawab ko rokta nahi.
      const contextInfo = await channelContext(ctx.sock).catch(() => undefined);
      const img = findPingImage();
      if (img) {
        try {
          // relay raaste se bhejte hain (upload cache hota hai), is liye signature caption mein khud lagate hain
          await sendCachedMedia(ctx.sock, ctx.from, 'image', `ping-image:${img.mtime}`,
            { image: { url: img.path }, mimetype: img.mimetype },
            { caption: `${text}\n\n${SIGNATURE}`, contextInfo, quoted: ctx.msg });
          return;
        } catch (e) {
          console.error('[PING] picture bhejna fail, text bhej rahe hain:', e.message);
        }
      }
      await ctx.sock.sendMessage(ctx.from, { text, contextInfo }, { quoted: ctx.msg });
    }
  },
  {
    name: 'menu',
    aliases: ['help', 'commands', 'list'],
    description: 'Saare commands ki list dikhata hai',
    category: 'general',
    async execute(ctx) {
      await require('../lib/menu').sendMenu(ctx);
    }
  },
  {
    name: 'alive',
    aliases: ['uptime'],
    description: 'Display bot status and cluster connection health',
    category: 'general',
    async execute(ctx) {
      const text = `👑 *${config.BOT_NAME} IS ONLINE & RUNNING*\n\n` +
        `• *App Dyno:* Node #${config.APP_ID}\n` +
        `• *Mode:* ${config.MODE}\n` +
        `• *Version:* 2.0.0 Extreme Edition\n` +
        `• *Database:* MongoDB Atlas Active\n\n` +
        `_Feel free to explore features using ${ctx.prefix}menu_`;
      await ctx.reply(text);
    }
  },
  {
    name: 'owner',
    aliases: ['creator', 'developer'],
    description: 'Get bot creator contact info',
    category: 'general',
    async execute(ctx) {
      const vcard = 'BEGIN:VCARD\n' +
        'VERSION:3.0\n' +
        `FN:${config.OWNER_NAME}\n` +
        `ORG:${config.BOT_NAME};\n` +
        `TEL;type=CELL;type=VOICE;waid=${config.OWNER_NUMBER}:+${config.OWNER_NUMBER}\n` +
        'END:VCARD';

      await ctx.sock.sendMessage(ctx.from, {
        contacts: {
          displayName: config.OWNER_NAME,
          contacts: [{ vcard }]
        }
      }, { quoted: ctx.msg });
    }
  }
];

module.exports = commands;
