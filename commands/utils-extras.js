const crypto = require('crypto');
const { extractText, unwrapMessage } = require('../lib/messageText');
const reminders = require('../lib/reminders');

const MORSE_MAP = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.',
  G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
  M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--',
  '-': '-....-', '/': '-..-.', '@': '.--.-.', '(': '-.--.', ')': '-.--.-',
  ':': '---...', '=': '-...-',
};
const REV_MORSE = Object.fromEntries(Object.entries(MORSE_MAP).map(([k, v]) => [v, k]));

function encodeMorse(text) {
  return String(text)
    .toUpperCase()
    .trim()
    .split(/\s+/)
    .map((word) => Array.from(word).map((ch) => MORSE_MAP[ch] || '?').join(' '))
    .join(' / ');
}

function decodeMorse(morse) {
  return String(morse)
    .trim()
    .split(/\s*\/\s*|\s{3,}/)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((tok) => REV_MORSE[tok] || '?')
        .join('')
    )
    .join(' ');
}

function generateStrongPassword(len) {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const symbols = '!@#$%^&*()-_=+[]{}';
  const all = upper + lower + digits + symbols;
  const pickChar = (pool) => pool[crypto.randomInt(0, pool.length)];

  // Har category se kam az kam 1 character zaroor ho, phir Fisher-Yates shuffle
  const chars = [pickChar(upper), pickChar(lower), pickChar(digits), pickChar(symbols)];
  for (let i = chars.length; i < len; i++) chars.push(pickChar(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function quotedTextOf(msg) {
  const norm = unwrapMessage(msg?.message);
  const ci =
    norm?.extendedTextMessage?.contextInfo ||
    norm?.imageMessage?.contextInfo ||
    norm?.videoMessage?.contextInfo ||
    norm?.documentMessage?.contextInfo;
  if (!ci?.quotedMessage) return '';
  return extractText(ci.quotedMessage);
}

module.exports = [
  {
    name: 'password',
    aliases: [],
    description: 'Strong random password banata hai (length 8-64, default 16)',
    category: 'utility',
    async execute(ctx) {
      let len = 16;
      if (ctx.args[0] !== undefined) {
        if (!/^\d+$/.test(ctx.args[0])) {
          return ctx.reply(`❌ Usage: *${ctx.prefix}password [8-64]*`);
        }
        len = parseInt(ctx.args[0], 10);
        if (len < 8 || len > 64) {
          return ctx.reply('❌ Length 8 se 64 ke darmiyan honi chahiye.');
        }
      }
      const pw = generateStrongPassword(len);
      return ctx.reply(`🔐 *Password (${len} chars):*\n\`\`\`${pw}\`\`\``);
    },
  },
  {
    name: 'hash',
    aliases: [],
    description: 'Text ka MD5, SHA1 aur SHA256 hash nikalta hai',
    category: 'utility',
    async execute(ctx) {
      if (!ctx.text) return ctx.reply(`Usage: *${ctx.prefix}hash <text>*`);
      const md5 = crypto.createHash('md5').update(ctx.text).digest('hex');
      const sha1 = crypto.createHash('sha1').update(ctx.text).digest('hex');
      const sha256 = crypto.createHash('sha256').update(ctx.text).digest('hex');
      return ctx.reply(
        `#️⃣ *Hashes:*\n` +
        `• *MD5:* \`${md5}\`\n` +
        `• *SHA1:* \`${sha1}\`\n` +
        `• *SHA256:* \`${sha256}\``
      );
    },
  },
  {
    name: 'morse',
    aliases: [],
    description: 'Text ko Morse code mein ya Morse ko text mein badalta hai (auto / enc / dec)',
    category: 'utility',
    async execute(ctx) {
      if (!ctx.text) return ctx.reply(`Usage: *${ctx.prefix}morse [enc|dec] <text or morse>*`);
      const first = String(ctx.args[0] || '').toLowerCase();
      let mode = 'auto';
      let input = ctx.text;
      if (first === 'enc' || first === 'dec') {
        mode = first;
        input = ctx.args.slice(1).join(' ').trim();
      }
      if (!input) return ctx.reply(`Usage: *${ctx.prefix}morse [enc|dec] <text or morse>*`);
      const looksMorse = /^[.\-/\s]+$/.test(input) && /[.\-]/.test(input);
      const decode = mode === 'dec' || (mode === 'auto' && looksMorse);
      const out = decode ? decodeMorse(input) : encodeMorse(input);
      return ctx.reply(`📡 *Morse (${decode ? 'Decode' : 'Encode'}):*\n${out}`);
    },
  },
  {
    name: 'charcount',
    aliases: [],
    description: 'Text ya replied message ke characters, words aur lines ginta hai',
    category: 'utility',
    async execute(ctx) {
      const target = ctx.text || quotedTextOf(ctx.msg);
      if (!target) return ctx.reply(`Usage: *${ctx.prefix}charcount <text>* ya kisi message par reply karein.`);
      const chars = Array.from(target).length;
      const noSpaces = Array.from(target.replace(/\s/g, '')).length;
      const words = target.trim() ? target.trim().split(/\s+/).length : 0;
      const lines = target.split(/\r?\n/).length;
      return ctx.reply(
        `📊 *Text Stats:*\n` +
        `• *Characters:* ${chars}\n` +
        `• *Without spaces:* ${noSpaces}\n` +
        `• *Words:* ${words}\n` +
        `• *Lines:* ${lines}`
      );
    },
  },
  {
    name: 'palindrome',
    aliases: [],
    description: 'Check karta hai ke text palindrome hai ya nahi (case/spaces/punctuation chhor kar)',
    category: 'utility',
    async execute(ctx) {
      const input = ctx.text || quotedTextOf(ctx.msg);
      if (!input) return ctx.reply(`Usage: *${ctx.prefix}palindrome <text>*`);
      const cleaned = input.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (!cleaned) return ctx.reply('❌ Check karne ke liye koi letter ya digit nahi mila.');
      const rev = Array.from(cleaned).reverse().join('');
      const ok = cleaned === rev;
      return ctx.reply(`${ok ? '✅' : '❌'} "${input}" palindrome ${ok ? 'hai' : 'nahi hai'}.`);
    },
  },
  {
    name: 'echo',
    aliases: [],
    description: 'Diya gaya text repeat karta hai (bot prefix loop guard ke saath)',
    category: 'utility',
    async execute(ctx) {
      if (!ctx.text) return ctx.reply(`Usage: *${ctx.prefix}echo <text>*`);
      // Bot ke apne sent messages fromMe ke taur par wapas aate hain — prefix se shuru text refuse karte hain taake infinite loop na bane
      if (ctx.text.trimStart().startsWith(ctx.prefix)) {
        return ctx.reply(`❌ Loop se bachne ke liye "${ctx.prefix}" se shuru hone wala text echo nahi kar sakte.`);
      }
      return ctx.sock.sendMessage(ctx.from, { text: ctx.text }, { quoted: ctx.msg });
    },
  },
  {
    name: 'remind',
    aliases: [],
    description: 'Reminder lagata hai (.remind 10m text — m/h, max 24h, restart par bhi mehfooz)',
    category: 'utility',
    async execute(ctx) {
      const durToken = ctx.args[0];
      const msgText = ctx.args.slice(1).join(' ').trim();
      const delayMs = reminders.parseDurationMs(durToken);
      if (!delayMs || !msgText) {
        return ctx.reply(`❌ Usage: *${ctx.prefix}remind <10m|2h> <reminder text>* (max 24h)`);
      }
      try {
        await reminders.createReminder(ctx.sock, {
          botNumber: ctx.botNumber,
          chatJid: ctx.from,
          userJid: ctx.sender,
          text: msgText,
          delayMs,
        });
        return ctx.reply(`⏰ Reminder set ho gaya (${durToken}): ${msgText}`);
      } catch (e) {
        return ctx.reply(`❌ ${e.message}`);
      }
    },
  },
];
