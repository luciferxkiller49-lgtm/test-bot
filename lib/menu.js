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

// ---- Menu ke groups: purpose ke hisaab se (sirf menu mein; commands ki apni category nahi badalti) ----
// [title, chhoti hint, "command naam ..."]. Jo command yahan nahi milti wo apni purani category ke naam ke neeche aati hai,
// is liye kuch bhi menu se gayab nahi hota. Nayi command ka group badalna ho to bas uska naam yahan ek line se doosri line mein karein.
const MENU_GROUPS = [
  ['MAIN', 'bot ki basic info', 'status ping menu alive owner pair uptime ping2 report'],
  ['DOWNLOAD', 'video, gaana, photo download', 'tiktok ytmp3 ytmp4 instagram play naat video ttmp3 pinterest mediafire fb'],
  ['QURAN & NAMAZ', 'surah, namaz ka waqt, durood', 'surah prayer praytime quranreminder daroodsharif kalimatayyiba'],
  ['DUA & ZIKR', 'duain aur zikr', 'duaforgiveness duarizq duaguidance duahealth zikrastaghfirullah zikralhamdulillah zikrsubhanallah zikrallahuakbar zikrlailahaillallah zikrlahawla'],
  ['HADITH & FACTS', 'hadith aur islami maloomat', 'hadithgoodmorals hadithcleanliness hadithtruth hadithpatience islamfact'],
  ['GROUP PROTECTION', 'auto delete / warn / kick (admin)', 'antilink dellink antivoice antisticker antivideo antipic antistatus antigcstatus2 antimention groupprotection delstory'],
  ['MEMBERS', 'member add / kick / admin banana', 'add kick kickall promote demote requests acceptall rejectall dismissall'],
  ['GROUP CONTROL', 'group ka naam, link, open/close', 'mute unmute open close revoke link ginfo updategdesc updategname gcpp newgc join out delete fun'],
  ['TAG & BROADCAST', 'sab ko tag ya message bhejna', 'tagall hidetag tagadmins broadcast poll'],
  ['WELCOME & GOODBYE', 'naye / jaane wale members ka message', 'welcome goodbye setwelcome setgoodbye'],
  ['GROUP STATUS', 'group status post aur jaanch', 'gcstatus gcdiag gcsniff'],
  ['CONTROL PANEL', 'poll se settings on/off', 'panel gpanel settings'],
  ['BOT SETUP', 'prefix, mode, naam, dp', 'setprefix mode setintro intro setbotdp botdp setownername ownername botname stickername description reactemojis adminaction'],
  ['AUTO FEATURES', 'khud chalne wali settings', 'autoread autotyping autoreact away afk recording statusview anticall anticallmsg'],
  ['PROFILE', 'apni profile / bio', 'updatebio getbio setname blocklist'],
  ['CHANNELS', 'WhatsApp channel follow / post / react', 'followchannel unfollowchannel chstatus channelreact newsletter forwardbot'],
  ['SECURITY & BAN', 'delete/edit bachao, ban, sudo', 'antidelete antiedit ban unban banlist sudo delsudo listsudo'],
  ['TEXT & ENCODE', 'text ko badalne wale tools', 'base64 unbase64 urlencode urldecode binary dbinary readmore convert'],
  ['CALC & INFO', 'hisaab, mausam, tarjuma, maloomat', 'calc calculate weather translate qr date timenow define wikipedia countryinfo rcolor'],
  ['ID & STALK', 'id / number ki maloomat', 'id lid person wstalk'],
  ['GAMES', 'khel aur sawal-jawab', 'roll flip 8ball dare truth rate ship compatibility riddle fortune mood'],
  ['ANIME REACTIONS', 'hug, kiss, slap jaisi actions', 'hug kiss slap pat cuddle kill bite poke wave dance cry blush smile wink highfive bonk yeet happy feed handhold smug'],
  ['JOKES & QUOTES', 'hansi, quotes, tareef', 'roast joke quote compliment motivate'],
  ['STICKER & MEDIA', 'sticker, audio effects, save', 'sticker take audioeffect effects save'],
  ['AI', 'sawal pooch kar jawab', 'ai chatbot'],
  ['VIEW ONCE & OWNER', 'view-once save, block, msg, forward', 'vv vv2 vv3 nice block unblock msg fullpp forward leave'],
  ['OWNER TOOLS', 'bot ki janch aur fix (owner)', 'botstatus botusers bot fixsession fuck'],
  ['HACK (PRANK)', 'sirf mazaq ke liye', 'hack mobilehack ighack fbhack fbihack snaphack hackmenu'],
];
// Naye (hal hi mein jode gaye) commands ka alag group — har ek ka chhota matlab saath dikhta hai
const NEW_GROUP_TITLE = 'NEW COMMANDS';
const NEW_COMMANDS = {
  password: 'strong password banao',
  hash: 'MD5 / SHA hash nikalo',
  morse: 'text <-> morse code',
  charcount: 'letters / words ginti',
  palindrome: 'ulta-seedha same check',
  echo: 'text dohrao',
  remind: 'kuch der baad yaad dilao',
  pick: 'list mein se ek chuno',
  random: 'do number ke beech random',
  slot: 'slot machine game',
  admins: 'group ke admins ki list',
  linkgc: 'group ka invite link',
  fixgc: 'group mein bot ka padhna theek',
};
// Hint lines (har group ke neeche ek chhoti line) band karni hon (menu lamba lage to): Config Var MENU_HINTS=0
const HINTS = process.env.MENU_HINTS !== '0';
const LRM = '\u200E'; // pehle akshar ka rukh left-to-right: Arabic bismillah ki wajah se poora menu right-align / ulta na ho

// MENU STYLE C ("Tech Box"). Bismillah ki line hatani ho to Config Var: MENU_BISMILLAH=0
function buildMenuText({ commands, ownerName, mode, prefix, channelUrl }) {
  const pfx = prefix || '.';
  const byName = new Map(commands.map((c) => [c.name, c]));
  const used = new Set();
  const sections = []; // { title, hint, lines }

  const cmdLine = (name) => `⌁ ${pfx}${mb(name)}`;
  const nSet = new Set(Object.keys(NEW_COMMANDS));
  for (const [title, hint, names] of MENU_GROUPS) {
    const list = names.split(/\s+/).filter((n) => byName.has(n) && !nSet.has(n));
    list.forEach((n) => used.add(n));
    if (list.length) sections.push({ title, hint, lines: list.map(cmdLine) });
  }
  // sad1..sad28 jaisi lambi qatar: ek line (ye bina prefix ke likhi jati hain)
  const sad = commands.filter((c) => c.category === 'sad sang').map((c) => c.name);
  if (sad.length) {
    sad.forEach((n) => used.add(n));
    const num = (n) => parseInt(String(n).replace(/\D/g, ''), 10) || 0;
    const sorted = sad.slice().sort((x, y) => num(x) - num(y));
    sections.push({ title: 'SAD SANG', hint: 'bina prefix ke likhein', lines: [`⌁ ${sorted[0]} … ${sorted[sorted.length - 1]}  (${sorted.length})`] });
  }
  // Naye commands ka alag group (matlab ke saath)
  const newOnes = Object.keys(NEW_COMMANDS).filter((n) => byName.has(n));
  newOnes.forEach((n) => used.add(n));
  if (newOnes.length) sections.push({ title: NEW_GROUP_TITLE, hint: 'nayi commands', lines: newOnes.map((n) => `⌁ ${pfx}${mb(n)} · ${NEW_COMMANDS[n]}`) });
  // Jo kisi group mein nahi aayi (bhavishya ki nayi commands): apni purani category ke naam ke neeche
  const rest = {};
  for (const c of commands) {
    if (used.has(c.name)) continue;
    const key = LABELS[c.category] || String(c.category || 'misc').toUpperCase();
    (rest[key] = rest[key] || []).push(c.name);
  }
  for (const [title, names] of Object.entries(rest)) sections.push({ title, hint: '', lines: names.map(cmdLine) });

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
  const head = headLines.map((l) => (l ? LRM + l : l)).join('\n');

  const body = [''];
  for (const sec of sections) {
    body.push(`${LRM}┌─〔 ${mbs(sec.title)} 〕`);
    if (sec.hint && HINTS) body.push(`${LRM}│ ✦ ${sec.hint}`);
    for (const line of sec.lines) body.push(`${LRM}│ ${line}`);
    if (sec.title.startsWith('HACK')) body.push(`${LRM}│ ⚠ ${mb('PRANK ONLY')}`);
    body.push(`${LRM}└──────────────`, '');
  }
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
