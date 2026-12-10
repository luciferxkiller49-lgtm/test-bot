# CHANGES.md

Har changed aur nayi file ki list, ek-line wajah, aur task reference:

## Changed Files
- `lib/pollPanel.js` (Task B): Fixed `getAggregateVotesInPollMessage` message shape & `meId`, added `decryptPollVote` with PN/LID candidate combos, added `getPollContent` fallback, and fixed `handlePollUpdate`.
- `bot.js` (Tasks B, C, E, G): Passed `sock` to `handleIncomingPollVote` + `getPollContent` fallback in `getMessage` (B); wired `patchMessageBeforeSending` & `markPatchReady` for group status `<enc mediatype>` (C); unwrapped `ephemeralMessage` via `lib/messageText.js` (E); rehydrated `reminders` on connect (G).
- `lib/groupStatus.js` (Task C): Added `patchBeforeSending`/`markPatchReady` so Baileys 7.0.2 attaches `mediatype` on `<enc>` for group status media, normalized `userJid`, and added fallback thumbnail/metadata support when `ffmpeg` is unavailable.
- `commands/gcstatus.js` (Task C): Unwrapped `ephemeralMessage`/`viewOnce` on incoming/quoted media, fixed quoted `downloadMediaMessage` key & caption priority, preserved `mimetype` & video thumbnail fallback, retried transient upload errors once, and fixed 479 (`smax-invalid`) reporting.
- `lib/store.js` (Task D): Made `getGroupSettings` fail-closed (`welcomeOn: false, goodbyeOn: false, _readError: true`, uncached) on Mongo read errors/missing DB without changing the `true` default on normal misses, and added short TTL (`STORE_CACHE_TTL_MS`, default 60s) to `this.cache`.
- `lib/antilink.js` (Task E): Unwrapped `ephemeralMessage` / `documentWithCaptionMessage` via `extractText` before link detection.
- `commands/fuck.js` (Security/Owner Audit): Tightened `.fuck` permission from `isInstanceOwner || isOwner` to `ctx.isOwner` only so `sudoList` cannot invoke it.

## New Files
- `lib/messageText.js` (Task E): Shared `unwrapMessage` and `extractText` helpers using Baileys `normalizeMessageContent` for `bot.js`, `lib/antilink.js`, and `commands/utils-extras.js`.
- `lib/reminders.js` (Task G): Mongo-backed reminder persistence (`remind:` prefix in `store.collection`), per-user cap (5), and `rehydrate()` on socket connect.
- `commands/utils-extras.js` (Task G): Added `password`, `hash`, `morse`, `charcount`, `palindrome`, `echo` (with prefix loop guard, no mentions), and `remind` (`utility`).
- `commands/fun-extras.js` (Task G): Added `pick`, `random`, and `slot` (`fun`).
- `commands/group-extras.js` (Task G): Added `admins`, `linkgc` (`group`), and `fixgc` (delegates to `commands/fixsession.js`, `owner`).
- `tests/poll-panel.test.js` (Task B): Offline unit test for encrypted PN/LID poll vote decryption, aggregation, and `store.setInstanceSettings`.
- `tests/gcstatus-payload.test.js` (Task C): Offline test for image/video `groupStatusMessageV2` payload, `patchBeforeSending`, fallback thumbnail, 420/479 ack collector, and `GCSTATUS_REUSE_MEDIA` default.
- `tests/store-cache.test.js` (Task D): Offline unit test for `store.js` fail-closed read error handling, default preservation, and short cache TTL.
- `tests/disappearing.test.js` (Task E): Offline unit test for `ephemeralMessage` unwrapping in `extractText` and `handleAntilink`.
- `tests/new-commands.test.js` (Task G): Offline unit tests with mock `ctx` for all 13 new commands, menu inclusion, and reminder rehydration.
- `CHANGES.md` (Deliverable): Summary of all modified and newly created files.
