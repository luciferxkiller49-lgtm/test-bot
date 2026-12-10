// Shared secrets — ye file git repo mein commit hoti hai (repo private hai, isliye safe).
// Yahan jo bhi value bhar denge, wahi value HAR Heroku app (in sab ~10 bots) khud-ba-khud
// use kar legi, bina har app mein Config Var alag se set kiye.
//
// Priority: agar kisi EK specific app par Heroku Config Var mein wahi naam alag se set hai,
// to Config Var jeetega (yahan ki value sirf tab use hoti hai jab Config Var khaali ho) —
// yani kisi ek app ko custom cookie/key deni ho to Heroku Config Var se override kar sakte hain.
//
// ZAROORI: ye sirf isliye theek hai kyunki repo PRIVATE hai. Agar kabhi repo public karein
// ya kisi naye banday ko access dein, pehle ye poori file khaali kar dein (ya values hata dein).
//
module.exports = {
  // Panel + sab bot apps mein BILKUL EK JAISI value honi chahiye (config.js ka apna
  // comment yehi kehta hai) — isi liye yahan rakhna safe aur sahi dono hai.
  PANEL_KEY: 'Allahisthebestcreator',

  // Bot owner ka number (country code ke saath, + ya 00 ke bina). Ek se zyada owner
  // chahiye hon to comma se likhein, sab ko owner-privileges milenge:
  // e.g. '923001234567,923009876543,923001112222'
  OWNER_NUMBER: '923206953771,923218268007,923257799716,923147609290',

  // MongoDB Atlas connection string — sab apps isi database ko share karte hain
  MONGODB_URI: 'mongodb+srv://newer55545_db_user:mtKdVkulpss1X9nn@naeem-md.jthkxgj.mongodb.net/',

  // Jo WhatsApp channels naye pair hone par auto-follow hone chahiye — comma se separate,
  // pehla link "main" channel samjha jata hai (menu mein dikhta hai).
  // ZAROORI: ye poori list hai (purane 9 + yahan jo bhi naya add karna ho) — agar sirf
  // naya link likh kar purane hata denge, to purane 9 channels auto-follow hona BAND ho
  // jayega (ye value poori tarah replace karti hai, add nahi). Naya channel add karna ho
  // to isi list ke AAKHIR mein ek aur link, comma laga kar, jod dein.
  CHANNEL_INVITES: [
    'https://whatsapp.com/channel/0029VbDr7L0Chq6KglTFUk16',
    'https://whatsapp.com/channel/0029Vb8uBP0HFxOyA9xGXC2S',
    'https://whatsapp.com/channel/0029Vb8pZ9CHVvTi56wgy40Q',
    'https://whatsapp.com/channel/0029VbDtvePDp2Q45xfSpA0k',
    'https://whatsapp.com/channel/0029VbD5jb61nozCAHIIQE0J',
    'https://whatsapp.com/channel/0029VbE63yoGpLHMT1ikDA0W',
    'https://whatsapp.com/channel/0029Vb9L0jRDDmFMZqKhyn33',
    'https://whatsapp.com/channel/0029Vb9DE5YA89Mbs6DwXu2w',
    'https://whatsapp.com/channel/0029Vb8fl8C9mrGWKx2e5s0Q',
    'https://whatsapp.com/channel/0029VbE4EKhEwEjoLADStP2s',
    'https://whatsapp.com/channel/0029VbEReDMCRs1sFnOEsq0f',
    'https://whatsapp.com/channel/0029VbDeYWU23n3ZIKEqxX3t',
    'https://whatsapp.com/channel/0029VbEXNRaLY6dF8TtMOI3L',
    'https://whatsapp.com/channel/0029Vb9RJsz3rZZVKTxdrJ0I',
  ].join(','),

  // youtube.com se li hui logged-in cookie — .song/.play/.video download ke liye
  // (Heroku ka IP kabhi "bot jaisa" lage to ye help karti hai). Expire ho sakti hai,
  // tab dobara nayi copy karni hogi.
  YOUTUBE_COOKIE: '__Secure-YNID=Cu0BCAUSnwEBrdpOCWenEGcMhI8GSg-J86jhh_Fo-8IFJcRgP4HGnj7bVFJQuA833ker0gHm469W8NzzR-M9gJbRUC7vvrirpYQCZ43PPjg3YkjwB1tCfHL7_-MsUmZhMYJZgZ33xX7RYMOQc1Gmz3Zc0ZMuZHuLkfl46DsaBeyb-fuv4AQANdKu9VIr80_lGIq4T9ZsBtKXxU9HgvVj6XMU7Iry5mMoBTJFAc8fMOre-w1QfPGpFwXpSrQBfaA3-Y3u_TlguWkwdbVfWOElCrO3K71VaayoENNu0pDkxIwBew8GnWcCFve8qwvRnbsC; __Secure-ROLLOUT_TOKEN=CPX73YTd8vHkqQEQ07zBs4-AmAMY4vLB6bG-mAM%3D; VISITOR_INFO1_LIVE=-Lm5eOI1qpE; VISITOR_PRIVACY_METADATA=CgJQSxIEGgAgJg%3D%3D; PREF=tz=Asia.Karachi&f7=100; __Secure-1PSIDTS=sidts-CjUBnJZzat7Jr4csjDjcE7WcaAHo2NNhTOWZ_TYsAoMLiW4-JZCr6_KLIH2wBAvpKLO1rebNIxAA; __Secure-3PSIDTS=sidts-CjUBnJZzat7Jr4csjDjcE7WcaAHo2NNhTOWZ_TYsAoMLiW4-JZCr6_KLIH2wBAvpKLO1rebNIxAA; __Secure-3PAPISID=JeniXavX_I6-IjU1/AXEv5pQEJuoQorZrp; __Secure-3PSID=g.a000FAlI5EWi-hvKbFp9ZudGGR-P1ZjdkhMQlnoLMidme-F3PgIxGJRiNeG1-SKUtkbmaAEWVQACgYKARYSARESFQHGX2Mi2-n1bLn8kOcdTAtQ7o_6qRoVAUF8yKq5YLnG55EliH3SxtGZMPh40076; __Secure-3PSIDCC=APD_SKF1VRzFc25DjBE1StPHyoX61csJdI6bsRRzUYbueKR1_uLfT5gOKgnIRY5prWHqrD6-FIw; SID=g.a000FAlI5EWi-hvKbFp9ZudGGR-P1ZjdkhMQlnoLMidme-F3PgIx9L3n6fQw7rKaULDoPR54hAACgYKAUgSARESFQHGX2Mi-GQfDyhI3pjJkvy0aKO1sBoVAUF8yKqL8jYm91euCTHYWsqG6_aN0076; __Secure-1PSID=g.a000FAlI5EWi-hvKbFp9ZudGGR-P1ZjdkhMQlnoLMidme-F3PgIx67BRjWDhxXAHAufTBENVFwACgYKAYcSARESFQHGX2MihDJISOiXkzQR7OjWP1ZMSxoVAUF8yKpYc-QyQVvSFPi3IwVy1nHF0076; HSID=ApXlLGT2do2ruGUs6; SSID=A8UeumFWzwZzk622s; APISID=LVD1aeeRz3IU9aqM/AUj8ePE_p7ejhd7dT; SAPISID=JeniXavX_I6-IjU1/AXEv5pQEJuoQorZrp; __Secure-1PAPISID=JeniXavX_I6-IjU1/AXEv5pQEJuoQorZrp; LOGIN_INFO=AFmmF2swRgIhAPz7w7CgQ1g6pmMZNnQ1m6YGdA1DMDN1ga1CF9KfdvVKAiEA3iYNWcw4VRfgs8C5WpbtP8G7KlZT4Bcqkj2jI27gr4Q:QUQ3MjNmeTA4d1lpNDBGOFEzS1o4RE9vY09sajZ6NFZ0b215bUZ1X28zNGF5dDJYbG5LVFZOTGIzU2JrSUFvb0VvMEVnZGNia0Q1eUktbU1mdTNMaEUwWWlUVm81OUVNbjFubjRqeTduT1k3aXpzSWs2Q0lLd2FCckhYa0dJVVZob2FESlJZUnlPZFFHTEJpR3VOdjkwRE9qYmJaeThnMXhR; SIDCC=APD_SKFCOejYSDZ76TpNXMhdYbaFAhuRNDR8l75FA3QfdjTERY4SVKRezNwDq2NuNk5vAlz_RvY; __Secure-1PSIDCC=APD_SKHgJo9cjuk9UNewRA6O_VLiDqGBSTW97dpnwe53Jbhy89nHtSjFP-aFsxbNbsii2prnIg; YSC=LtryJXnEf28',

  // Optional bonus downloader — bina iske bhi .song/.play/.video chalta hai (code-only
  // tareeqa default hai), ye sirf extra reliability ke liye hai agar key ho to.
  //
  // 10 free-quota keys: lib/apiPool.js ye already (koi code-change nahi chahiye) rotate
  // karta hai — ek key quota khatam/fail ho to khud agli try karta hai. Jitni keys hon
  // utni bhar dein (1 se 10 tak), khaali chhodi hui slots ignore ho jati hain.
  FASTSAVER_API_KEY_1: 'fs_sk_6n1x9n2j9z9y8c9r5q8m1o7x8i4d',
  FASTSAVER_API_KEY_2: 'fs_sk_0h7v9i1s6a3l2v1e2n4t4t7l3u6z',
  FASTSAVER_API_KEY_3: 'fs_sk_1k8g3z1w5p1h8o8u4v7o9q3a7y8a',
  FASTSAVER_API_KEY_4: 'fs_sk_6n1x9n2j9z9y8c9r5q8m1o7x8i4d',
  FASTSAVER_API_KEY_5: 'fs_sk_8j5a6z0l2r8o1s1i5b2x1h6c2r6a',
  FASTSAVER_API_KEY_6: 'fs_sk_1o1a7o5q0f8i0o0f4q4n5b2k5y9u',
  FASTSAVER_API_KEY_7: 'fs_sk_7p8h8w2x4k6l5w0j1i2z8e9t1v4g',
  FASTSAVER_API_KEY_8: 'fs_sk_5j9u2m7j8w4t2i2a6s1r9x7s1m0t',
  FASTSAVER_API_KEY_9: 'fs_sk_3g8w5q8j0b8y4q1h2l5u9t7o5v7r',
  FASTSAVER_API_KEY_10: '',

  // Agar .ai / chatbot feature OpenAI use karta hai
  OPENAI_API_KEY: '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',
};
