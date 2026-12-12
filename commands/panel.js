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
    description: 'Group ki settings (welcome, goodbye, antilink waghera) WhatsApp Poll se badlein — ek ya kai groups ek sath',
    category: 'group',
    async execute(ctx) {
      const ownerLike = ctx.isInstanceOwner || ctx.isOwner;
      const args = (ctx.args || []).map((x) => String(x).toLowerCase());
      const forceNew = args.some((x) => ['new', 'reset', 'fresh'].includes(x));
      const selfJid = `${ctx.botNumber}@s.whatsapp.net`;

      // ---- Group ke andar: polls private (owner ki self-chat / admin ki apni DM) mein jati hain, group mein nahi ----
      if (ctx.isGroup) {
        if (!ctx.isAdmin && !ownerLike) {
          return ctx.reply('❌ Aap is group ke admin nahi hain — sirf admin group ki settings badal sakta hai.');
        }
        const dest = ownerLike ? selfJid : ctx.sender;
        if (!dest || String(dest).endsWith('@g.us')) return ctx.reply('❌ Aap ki private chat ka pata nahi chala, bot ko pehle ek message karein.');
        let name = null;
        try { name = (await require('../lib/groupMeta').getGroupMeta(ctx.sock, ctx.from))?.subject; } catch (e) { /* naam na mile to jid chalega */ }
        const warn = ctx.isBotAdmin ? '' : '\n⚠️ Bot is group mein admin nahi, isliye antilink/antivoice jaisi settings tab tak lagengi nahi jab tak bot ko admin na banayein.';
        const { sent, alreadyHad } = await pollPanel.sendGroupPolls(ctx.sock, ctx.botNumber, dest, ctx.from, name || 'Group', { onlyMissing: !forceNew });
        if (!sent && alreadyHad) return ctx.reply('ℹ️ Is group ki polls aap ki private chat mein pehle se maujood hain — wahin vote badal lein.\nNayi chahiye to *.gpanel new*.' + warn);
        return ctx.reply(`✅ ${sent} poll(s) aap ki private chat mein bhej di gayi hain — wahan vote karein (group mein kuch nahi aaya).${warn}`);
      }

      // ---- Self-chat (sirf owner): saare groups ki list, phir ek ya kai groups chun kar polls ----
      if (!ownerLike) return ctx.reply('❌ Ye command group mein ya bot owner ki self-chat mein chalta hai.');
      let all = {};
      try { all = (await ctx.sock.groupFetchAllParticipating()) || {}; } catch (e) { all = {}; }
      const { botIsAdminIn } = require('../lib/scope');
      const groups = Object.entries(all)
        .map(([jid, meta]) => ({ jid, name: meta.subject || jid, botAdmin: botIsAdminIn(meta, ctx.sock) }))
        .sort((x, y) => x.name.localeCompare(y.name) || x.jid.localeCompare(y.jid));
      if (!groups.length) return ctx.reply('ℹ️ Bot abhi kisi group mein nahi hai.');

      // selection: "1,3,7"  "1 3 7"  "2-5"  "all"
      const picks = new Set();
      for (const tok of args.join(',').split(/[,\s]+/).filter(Boolean)) {
        if (['new', 'reset', 'fresh'].includes(tok)) continue;
        if (tok === 'all' || tok === 'sab') { groups.forEach((_, i) => picks.add(i + 1)); continue; }
        const r = /^(\d+)-(\d+)$/.exec(tok);
        if (r) { for (let i = Math.min(+r[1], +r[2]); i <= Math.max(+r[1], +r[2]); i++) picks.add(i); continue; }
        if (/^\d+$/.test(tok)) picks.add(parseInt(tok, 10));
      }

      if (!picks.size) {
        const lines = groups.slice(0, 80).map((g, i) => `${i + 1}. ${g.name}${g.botAdmin ? '' : '  ⚠️ (bot admin nahi)'}`);
        return ctx.reply(
          `👥 Aap ke bot ke groups:\n\n${lines.join('\n')}\n\n` +
          `Polls ke liye likhein:\n• *${ctx.prefix}gpanel 3* (ek group)\n• *${ctx.prefix}gpanel 1,3,7* (kai groups ek sath)\n• *${ctx.prefix}gpanel 2-5* ya *${ctx.prefix}gpanel all*\n\n` +
          `Ek vote chune hue sab groups par lagta hai. Jahan bot admin nahi wahan antilink jaisi settings skip ho jati hain (welcome/goodbye lag jate hain).`);
      }
      const bad = [...picks].filter((n) => n < 1 || n > groups.length);
      if (bad.length) return ctx.reply(`❌ Ye number list mein nahi: ${bad.join(', ')} (1 se ${groups.length} tak).`);

      const chosen = [...picks].sort((a, b) => a - b).map((n) => groups[n - 1]);
      const label = chosen.length === 1 ? chosen[0].name : `Groups ${[...picks].sort((a, b) => a - b).join(',')}`.slice(0, 40);
      const { sent, alreadyHad } = await pollPanel.sendGroupPolls(ctx.sock, ctx.botNumber, ctx.from, chosen.map((g) => g.jid), label, { onlyMissing: !forceNew });
      const noBot = chosen.filter((g) => !g.botAdmin).map((g) => g.name);
      const note = noBot.length ? `\n⚠️ In ${noBot.length} group(s) mein bot admin nahi (antilink jaisi settings skip hongi): ${noBot.slice(0, 6).join(', ')}${noBot.length > 6 ? '…' : ''}` : '';
      if (!sent && alreadyHad) return ctx.reply(`ℹ️ ${chosen.length} group(s) ki polls pehle se is chat mein maujood hain — unhi par vote badal lein.\nDobara chahiye to *${ctx.prefix}gpanel ${[...picks].join(',')} new*.${note}`);
      return ctx.reply(`✅ ${chosen.length} group(s) ke liye ${sent} poll(s) bhej di gayin — ek vote sab par lagega.${note}`);
    },
  },
];
