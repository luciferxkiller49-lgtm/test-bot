const { getGroupMeta } = require('../lib/groupMeta');
const { isAdminP, userPart } = require('../lib/groupUtil');
const fixSessionCmd = require('./fixsession')[0];

module.exports = [
  {
    name: 'admins',
    aliases: [],
    description: 'Group ke saare admins ki list (mentions ke saath) dikhata hai',
    category: 'group',
    async execute(ctx) {
      if (!ctx.isGroup) return ctx.reply('❌ Ye command sirf group mein chalti hai.');
      const meta = await getGroupMeta(ctx.sock, ctx.from);
      const admins = (meta.participants || []).filter(isAdminP);
      if (!admins.length) return ctx.reply('ℹ️ Is group mein koi admin nahi mila.');

      const mentions = admins.map((p) => p.id).filter(Boolean);
      const lines = admins.map((p, i) => {
        const role = p.admin === 'superadmin' ? 'Owner' : 'Admin';
        const label = p.notify || p.name || '';
        const tag = `@${userPart(p.id)}`;
        return `${i + 1}. ${tag}${label ? ` (${label})` : ''} — _${role}_`;
      });

      return ctx.sock.sendMessage(
        ctx.from,
        { text: `👑 *Group Admins (${admins.length}):*\n\n${lines.join('\n')}`, mentions },
        { quoted: ctx.msg }
      );
    },
  },
  {
    name: 'linkgc',
    aliases: [],
    description: 'Group ka invite link deta hai (bot admin hona zaroori)',
    category: 'group',
    async execute(ctx) {
      if (!ctx.isGroup) return ctx.reply('❌ Ye command sirf group mein chalti hai.');
      if (!ctx.isBotAdmin) return ctx.reply('❌ Pehle bot ko group admin banayein.');
      const code = await ctx.sock.groupInviteCode(ctx.from);
      return ctx.reply(`🔗 https://chat.whatsapp.com/${code}`);
    },
  },
  {
    name: 'fixgc',
    aliases: [],
    description: 'fixsession ka alias: kharab encryption session saaf karta hai (sirf bot owner)',
    category: 'owner',
    execute(ctx) {
      return fixSessionCmd.execute(ctx);
    },
  },
];
