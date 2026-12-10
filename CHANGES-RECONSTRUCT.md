# Naeem-MD — Part 1–9 ka mukammal (reconstructed) build

Ye repo = original bot + Part 1 se 9 ke saare fix, ek hi jagah, aur is par poora test-suite chala hua hai (neeche).
Admin-dashboard ki tabdeeliyan is mein NAHI hain.

## Foran dhyan dene wali baatein
- **APP_ID zaroori hai** (1–10, har Heroku app ka alag). Na ho to app crash nahi hoti, lekin koi bot session load nahi hota aur pairing 503 deti hai.
- **Naye/fresh sessions ke liye alag DB:** Config Var `DB_NAME` (default `naeembot`). Temporary/test deployment ke liye `DB_NAME=naeembot_test` rakho — purane sessions bilkul nahi uthenge.
- Root ki purani `mongoAuth.js` aur `reconnect.js` hata di gayi hain (bot sirf `lib/` wali istemal karta hai).

## Config Vars (sab optional, jo likhe hain unka default)
| Var | Default | Kya karta hai |
|---|---|---|
| `APP_ID` | (zaroori) | server ka number |
| `DB_NAME` | `naeembot` | Mongo database ka naam |
| `MONGO_POOL` | `20` | Mongo connections ki had har dyno par |
| `VIEWONCE_AUTOSAVE` | band | `1` = purana view-once auto-save (har message par kharch) |
| `CMD_REACT` | `done` | `off` / `done` (sirf ✅/❌) / `all` (⏳ bhi) |
| `KEEP_MENU_ON_RELINK` | band | `1` = relink par apna menu dp rakho |
| `PAIR_REPLACE` | on | `0` = purana tareeka (linked number par naya code nahi) |
| `BROADCAST_POLL_MS` | 600000 | .forwardbot poll (kam se kam 5 min) |
| `DL_CONCURRENCY` / `DL_TIMEOUT_MS` | 2 / 120000 | downloads ki had |
| `DELETE_GAP_MS` / `DELETE_ACK_MS` | 300 / 1200 | moderation deletes ka gap / server-error intezar |
| `GCSTATUS_GAP_MS` | 3000 | `.gcstatus all` mein groups ke beech gap |
| `GCSTATUS_META` | `media` | pic/video status par `type=media`+`<meta is_group_status>` (`all` = text par bhi, `off` = band) |
| `GCSTATUS_REUSE_MEDIA` | band | `1` = media ek hi baar upload (purana, pic ke liye kharab) |
| `GCSTATUS_BG` | `#128C7E` | text status ka background |
| `REVOKE_STRATEGY` | `auto` | status delete: `auto` (meta-standard+meta-wrapped) / `all` / ek tareeqe ka naam |
| `GCSTATUS_DEBUG` | band | `1` = purane debug logs |

## Nayi / badli hui commands
`.gcdiag`, `.gcsniff on|phone|raw|off`, `.gcstatus list`, `.gcstatus <number> <text>`, `.delstory <tareeqa>`, `.antilink all|wa` (ab mode nahi badalta), `.antilink` (bina argument = abhi ki setting), `.settings` (sahi fields), `.time/.date` (number ke country ke hisaab se).

## Test checklist — 3–4 asli numbers par (is tarteeb se)
0. Naye Heroku app par `APP_ID=1`, `DB_NAME=naeembot_test`. Logs mein ye lines aani chahiyen: `[WA-VERSION] version 2.3000.x`, `Found 0 saved sessions`, `Successfully loaded 218 commands`.
1. Number A pair karo (site ya `.pair`) → "connected" message, `.ping`, `.menu`. Koi `reason: 405` nahi.
2. A ko dobara pair karo, code **mat** lagao → A online rahe. Phir dobara pair karke code lagao → naya connect, purana phone ke Linked Devices se hat jaye.
3. Test group (A admin, doosra account B member): `.antilink on/delete/warn/all/wa`, 4 link ek saath, `.antipic`, `.antivoice`, `.antisticker`; welcome/goodbye (do bots ek group mein = ek hi welcome); `.antidelete` (har bot apni copy).
4. Group status: text `.gcstatus hi` (ek group), `.gcstatus list` + `.gcstatus 1 hi`, phir pic reply `.gcstatus 1`, phir `.gcstatus all`. Group mein dekho laga ya nahi.
5. Antistatus: B se status lagwao → `.antistatus kick` (pakka kaam karta hai) aur `.antistatus delete`. Delete na ho to: `.gcsniff on`, phone se status post + admin-delete karo, `.gcsniff phone` ka output bhejo.
6. Owner-only: B se `.vv`, `.newsletter`, `.out` → "only for the bot owner". `.settings`, `.status`, `.time`.
7. 30–60 minute soak: logs mein `[MEM]` 512MB se door, koi bar bar `Connection closed` nahi.

## Rollback
Heroku Dashboard → Activity → purani release par "Roll back". Sessions Mongo mein mehfooz rehte hain.
