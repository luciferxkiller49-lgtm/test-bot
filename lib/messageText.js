const { normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');

// Baileys 7 mein messages.upsert ephemeralMessage (disappearing messages) ya documentWithCaptionMessage
// ko unwrap kiye baghair bhejta hai — dono bot.js aur antilink.js ke liye ek hi jagah unwrap karte hain.
function unwrapMessage(message) {
  if (!message || typeof message !== 'object') return {};
  return normalizeMessageContent(message) || message;
}

function extractText(message) {
  const m = unwrapMessage(message);
  const type = getContentType(m);
  if (type === 'conversation') return m.conversation || '';
  if (type === 'extendedTextMessage') return m.extendedTextMessage?.text || '';
  if (type === 'imageMessage') return m.imageMessage?.caption || '';
  if (type === 'videoMessage') return m.videoMessage?.caption || '';
  if (type === 'documentMessage') return m.documentMessage?.caption || '';
  return (
    m?.conversation ||
    m?.extendedTextMessage?.text ||
    m?.imageMessage?.caption ||
    m?.videoMessage?.caption ||
    m?.documentMessage?.caption ||
    ''
  );
}

module.exports = { unwrapMessage, extractText };
