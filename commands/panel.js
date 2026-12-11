const pollPanel = require('../lib/pollPanel');

// .panel — PHASE 1: khud (self) ke on/off settings, har command apna ALAG poll-question
// hai ("Antidelete — on rakhna hai ya off?", jawab On/Off). Dobara .panel chalane se sirf
// WO polls bhejta hai jo abhi tak nahi bheji gayin — jo pehle se maujood hain unhe
// dobara nahi banata. Bilkul fresh (sab dobara) chahiye ho to ".panel new" chalayein.
//
// Group-wala hissa: .gpanel (neeche; '.settings' naam pehle se bot ki dusri command ka hai). Group ke andar admin ke liye us group ki polls; self-chat mein
// owner ke liye numbered list se koi group chun kar uski polls (group ki chat mein spam nahi hota).
module.exports = [
  {
    name: 'panel',
    aliases: ['toggles', 'switches'],
    description: 'Har setting ke liye alag WhatsApp Poll-question bhejta hai (abhi self-only)',
    category: 'owner',
    async execute(ctx) {
      if (!ctx.isOwner) return ctx.reply('❌ Ye command sirf bot owner ke liye hai.');
      if (ctx.isGroup) {
        return ctx.reply('ℹ️ *.panel* sirf self-chat (apni khud ki DM) ke liye hai. Is group ki settings ke liye yahin *.gpanel* likhein.');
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
  {
    name: 'gpanel',
    aliases: ['grouppanel', 'gpoll'],
    description: 'Group ki settings (welcome, goodbye, antilink waghera) WhatsApp Poll se badlein',
    category: 'group',
    async execute(ctx) {
      const { botIsAdminIn } = require('../lib/scope');
      const ownerLike = ctx.isInstanceOwner || ctx.isOwner;
      const a0 = String(ctx.args?.[0] || '').toLowerCase();
      const forceNew = ['new', 'reset', 'fresh'].includes(a0) || ['new', 'reset', 'fresh'].includes(String(ctx.args?.[1] || '').toLowerCase());

      // ---- Group ke andar ----
      if (ctx.isGroup) {
        if (!ctx.isAdmin && !ownerLike) {
          return ctx.reply('❌ Aap is group ke admin nahi hain — sirf admin group ki settings badal sakta hai.');
        }
        const warn = ctx.isBotAdmin ? '' : '\n⚠️ Bot is group mein admin nahi, isliye antilink/antivoice jaisi settings tab tak kaam nahi karengi jab tak bot ko admin na banayein.';
        const { sent, alreadyHad } = await pollPanel.sendGroupPolls(ctx.sock, ctx.botNumber, ctx.from, ctx.from, null, { onlyMissing: !forceNew });
        if (!sent && alreadyHad) return ctx.reply('ℹ️ Is group ki polls pehle se yahin maujood hain — unhi par vote badal lein (sirf admin ka vote lagta hai).\nNayi chahiye to *.gpanel new*.' + warn);
        return ctx.reply(`✅ ${sent} poll(s) bheji gayin (sirf group admin ka vote lagta hai).${warn}`);
      }

      // ---- Self-chat (sirf owner) ----
      if (!ownerLike) return ctx.reply('❌ Ye command group mein ya bot owner ki self-chat mein chalta hai.');
      let all = {};
      try { all = (await ctx.sock.groupFetchAllParticipating()) || {}; } catch (e) { all = {}; }
      const groups = Object.entries(all)
        .filter(([, meta]) => botIsAdminIn(meta, ctx.sock))
        .map(([jid, meta]) => ({ jid, name: meta.subject || jid }))
        .sort((x, y) => x.name.localeCompare(y.name));
      if (!groups.length) return ctx.reply('ℹ️ Aap ka bot abhi kisi group mein admin nahi hai.');

      const n = parseInt(a0, 10);
      if (!n) {
        const lines = groups.slice(0, 40).map((g, i) => `${i + 1}. ${g.name}`);
        return ctx.reply(`👥 Jin groups mein bot admin hai:\n\n${lines.join('\n')}\n\nKisi group ki polls ke liye likhein: *${ctx.prefix}gpanel <number>*  (maslan *${ctx.prefix}gpanel 2*)`);
      }
      const g = groups[n - 1];
      if (!g) return ctx.reply(`❌ ${n} number ka group nahi mila (1 se ${groups.length} tak).`);
      const { sent, alreadyHad } = await pollPanel.sendGroupPolls(ctx.sock, ctx.botNumber, ctx.from, g.jid, g.name, { onlyMissing: !forceNew });
      if (!sent && alreadyHad) return ctx.reply(`ℹ️ *${g.name}* ki polls pehle se is chat mein maujood hain — unhi par vote badal lein.\nDobara chahiye to *${ctx.prefix}gpanel ${n} new*.`);
      return ctx.reply(`✅ *${g.name}* ki ${sent} poll(s) bhej di gayin.`);
    },
  },
];
