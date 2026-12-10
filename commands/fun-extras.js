const crypto = require('crypto');

const MAX_RANDOM_RANGE = 1_000_000_000;
const SLOT_SYMBOLS = ['🍒', '🍋', '🍇', '🍉', '🔔', '💎', '7️⃣'];

module.exports = [
  {
    name: 'pick',
    aliases: [],
    description: 'List (| ya comma se alag) mein se ek random item chunta hai',
    category: 'fun',
    async execute(ctx) {
      if (!ctx.text) return ctx.reply(`Usage: *${ctx.prefix}pick tea | coffee | juice*`);
      const sep = ctx.text.includes('|') ? '|' : ',';
      const items = ctx.text.split(sep).map((s) => s.trim()).filter(Boolean);
      if (items.length < 2) {
        return ctx.reply(`❌ Kam az kam 2 options likhein (| ya , se alag): *${ctx.prefix}pick A | B*`);
      }
      const chosen = items[crypto.randomInt(0, items.length)];
      return ctx.reply(`🎯 *Picked:* ${chosen}`);
    },
  },
  {
    name: 'random',
    aliases: [],
    description: 'Do numbers ke darmiyan ek random integer deta hai',
    category: 'fun',
    async execute(ctx) {
      if (ctx.args.length < 2 || !/^-?\d+$/.test(ctx.args[0]) || !/^-?\d+$/.test(ctx.args[1])) {
        return ctx.reply(`Usage: *${ctx.prefix}random <min> <max>*`);
      }
      const a = parseInt(ctx.args[0], 10);
      const b = parseInt(ctx.args[1], 10);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || hi - lo > MAX_RANDOM_RANGE) {
        return ctx.reply(`❌ Range zyada se zyada ${MAX_RANDOM_RANGE} ho sakti hai.`);
      }
      const n = crypto.randomInt(lo, hi + 1);
      return ctx.reply(`🎲 *Random (${lo}–${hi}):* ${n}`);
    },
  },
  {
    name: 'slot',
    aliases: [],
    description: 'Slot machine khelta hai (jackpot check ke saath)',
    category: 'fun',
    async execute(ctx) {
      const reels = [
        SLOT_SYMBOLS[crypto.randomInt(0, SLOT_SYMBOLS.length)],
        SLOT_SYMBOLS[crypto.randomInt(0, SLOT_SYMBOLS.length)],
        SLOT_SYMBOLS[crypto.randomInt(0, SLOT_SYMBOLS.length)],
      ];
      let outcome = '😅 Better luck next time!';
      if (reels[0] === reels[1] && reels[1] === reels[2]) {
        outcome = (reels[0] === '7️⃣' || reels[0] === '💎')
          ? '🎉 *JACKPOT!!!*'
          : '🏆 *BIG WIN!* Teeno match ho gaye!';
      } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
        outcome = '✨ *Small win!* Do match hue.';
      }
      return ctx.reply(`🎰 [ ${reels.join(' | ')} ]\n${outcome}`);
    },
  },
];
