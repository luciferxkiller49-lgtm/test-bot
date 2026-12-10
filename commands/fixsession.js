// .fixsession        — GROUP mein: is group ki kharab keys saaf (mild)
// .fixsession full   — GROUP mein: upar wala + members ke pairwise sessions bhi (agar mild se theek na ho)
// .fixsession        — DM mein: isi chat ke contact ka pairwise session saaf (bot is specific banda
//                      ke messages decrypt nahi kar pa raha / reply nahi karta to)
// Sirf bot ka owner.
module.exports = [
  {
    name: 'fixsession',
    aliases: ['fixgroup', 'fixkeys', 'fixdm'],
    description: 'Kharab encryption session saaf karta hai (group ho to group, DM ho to us contact ka). .fixsession full = group mein zyada gehra',
    category: 'owner',
    async execute(ctx) {
      if (!ctx.isOwner) return ctx.reply('❌ Ye command sirf bot owner ke liye hai.');

      if (!ctx.isGroup) {
        // FIX: pehle ye command sirf groups mein kaam karti thi — kisi ek DM contact ka session
        // kharab ho (jaise @lid-addressed contacts mein dekha gaya: assertSessions se bhi theek
        // nahi hota) to usay fix karne ka koi tareeqa nahi tha.
        let r;
        try {
          r = await ctx.fixUserSession(ctx.from);
        } catch (e) {
          return ctx.reply(`❌ Fix nahi ho saka: ${e.message}`);
        }
        if (!r.sessions) return ctx.reply('ℹ️ Is contact ka koi purana session mila hi nahi — shayad masla kahin aur hai.');
        return ctx.reply(
          `✅ Is contact ki ${r.sessions} session key saaf ho gayin.\n\n` +
          `Ab is chat mein unhe (ya khud) ek naya message bhejne ko kahein — WhatsApp session khud naye sire se bana lega. Purani (is se pehle bheji) media/messages wapas nahi aayenge.`
        );
      }

      const full = String(ctx.args?.[0] || '').toLowerCase() === 'full';

      let participants = [];
      if (full) {
        try { participants = (await ctx.sock.groupMetadata(ctx.from)).participants || []; } catch (e) {}
      }
      let r;
      try {
        r = await ctx.fixGroupSession(ctx.from, { full, participants });
      } catch (e) {
        return ctx.reply(`❌ Fix nahi ho saka: ${e.message}`);
      }
      const parts = [`${r.senderKeys} sender key`, `${r.memory} memory`];
      if (full) parts.push(`${r.sessions} member session`);
      return ctx.reply(
        `✅ Is group ki ${parts.join(', ')} saaf ho gayin.\n\n` +
        `Ab group mein koi bhi ek message bhejein, phir 1 se 2 minute baad command try karein — keys WhatsApp khud naye bana leta hai.` +
        (full ? '' : `\nAgar phir bhi jawab na aaye to *${ctx.prefix}fixsession full* chalayein.`)
      );
    },
  },
];
