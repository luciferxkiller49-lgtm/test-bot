const pollPanel = require('../lib/pollPanel');

// .panel — PHASE 1: khud (self) ke on/off settings, har command apna ALAG poll-question
// hai ("Antidelete — on rakhna hai ya off?", jawab On/Off). Dobara .panel chalane se sirf
// WO polls bhejta hai jo abhi tak nahi bheji gayin — jo pehle se maujood hain unhe
// dobara nahi banata. Bilkul fresh (sab dobara) chahiye ho to ".panel new" chalayein.
//
// Group-wala hissa (admin-groups poll, all-groups poll, in-group filtered view, mode-wale
// features jaise antilink ke Off/Delete/Kick/Warn) agle phase mein isi shape par aayega.
module.exports = [
  {
    name: 'panel',
    aliases: ['toggles', 'switches'],
    description: 'Har setting ke liye alag WhatsApp Poll-question bhejta hai (abhi self-only)',
    category: 'owner',
    async execute(ctx) {
      if (!ctx.isOwner) return ctx.reply('❌ Ye command sirf bot owner ke liye hai.');
      if (ctx.isGroup) {
        return ctx.reply('ℹ️ Abhi ye sirf self-chat (apni khud ki DM) mein kaam karta hai — group-wala poll jald aa raha hai. Apne number ko message kar ke try karein.');
      }

      const forceNew = ['new', 'reset', 'fresh'].includes(String(ctx.args?.[0] || '').toLowerCase());
      const { sent, alreadyHad } = await pollPanel.sendSelfPolls(ctx.sock, ctx.botNumber, ctx.from, { onlyMissing: !forceNew });

      if (sent && alreadyHad) {
        return ctx.reply(`✅ ${sent} nayi poll(s) bheji gayin.\nℹ️ Baaki ${alreadyHad} pehle se isi chat mein maujood hain — unhi par vote badal lein.`);
      }
      if (sent) return ctx.reply(`✅ ${sent} poll(s) bhej di gayin — jis par vote karenge wahi ON ho jayega.`);
      return ctx.reply('ℹ️ Saari settings-poll pehle se isi chat mein maujood hain — unhi par vote badal lein.\nBilkul nayi (dobara) chahiye ho to *.panel new* likhein.');
    },
  },
];
