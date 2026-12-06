# Memory Swipe — Roadmap

> **LV:** Kas izdarīts, kas notiek tagad, un kas vēl plānots vai apspriests, bet nav
> izdarīts. Statuss: ✅ pabeigts · 🟡 procesā · ⬜ plānots · 💡 ideja · ⚠️ tehniskais parāds.

_Last updated: 2026-12-06._

## Now (this cycle)

- 🟡 **Ship v1.3.0 to the App Store.** On TestFlight as build 20 (37 languages +
  incremental/background duplicate scan + swipe-to-sort + balanced group actions +
  pre-release quality pass). Pending final user sign-off on TestFlight. Then:
  1. `node tools/asc-localize.mjs 1.3.0` — create the ASC version + apply localized
     listings for the **13 top markets** (en, de, fr, es, pt-BR, it, ru, nl, tr, ja, ko,
     zh-Hans, zh-Hant). *(Was blocked while 1.1.1 was in review; 1.1.1 is now live → unblocked.)*
  2. Set **What's New** (37 languages, faster/live duplicate scan, swipe-to-sort).
  3. Attach build 20 → submit to review (`asc-submit.mjs`).

## Next

- ⬜ **Remaining App Store locales.** ~18 more Apple-supported listing locales beyond the
  13 already prepared, to match the 37 in-app languages where Apple supports them.
  (Note: Latvian is not an App Store listing locale — in-app only.)
- ⬜ **Duplicates: auto-refresh on focus (decision pending).** Today results don't
  re-scan when you revisit the screen (manual **Rescan**; the fingerprint cache makes it
  cheap). Discussed this cycle; data-safe as-is. Decide whether to auto-refresh so items
  set aside via other flows drop out without a manual rescan.
- ⬜ **Widget: confirm PhotoKit access in the extension.** Unverified whether the
  WidgetKit extension inherits the app's Photos access; fallback currently shows "Open
  Memory Swipe". May need an App Group. Verify on device and finish the real-photo widget.

## Later — "make it a real, modern game" (major direction)

We want to turn photo cleanup into a genuinely fun, modern, game-like experience while
staying private, honest, and calm. **A full redesign brief has been handed to our UI/UX
designer** (`memory-swipe-redesign-brief.zip`: BRIEF, GAME-IDEAS, TECH-CONSTRAINTS +
current design system & screenshots).

Candidate mechanics to design & build (from the brief — pick, refine, don't do all):
- ⬜ **Progress & mastery** — library "cleaned %", months/albums as levels/chapters, honest **space-reclaimed** as the real high score.
- ⬜ **Session as a round** — clear framing + a strong, honest payoff screen (count-up of decisions, duplicates cleared, space freed).
- ⬜ **Gentle habit** — daily goal / small mission; a *kind* streak (no shaming); On This Day as a daily draw.
- ⬜ **Earned cosmetic rewards** — card skins, swipe effects, palettes, app icons, achievement badges, a local trophy shelf (no store, no social).
- ⬜ **Modes** — Blitz (timed), Deep clean, Duplicate hunt, Memory lane.
- ⬜ **Feel** — richer motion, optional **sound design** (new setting), refined haptics.
- Sequence: designer explores 2–3 directions → we pick → full design → implement in Reanimated/RN.

## Someday / maybe (ideas, not committed)

- 💡 **Android** via EAS (config already has an Android package; not a current priority).
- 💡 Smarter grouping (screenshots, bursts, blurry-shot detection).
- 💡 Optional, privacy-preserving, on-device-only stats/insights.

## Tech debt & constraints

- ⚠️ **Xcode 27 / iOS 27 SDK before April 2027** (ITMS-90725). From April 2027 uploads
  need the iOS 27 SDK. Bump Expo SDK to one supporting Xcode 27 and switch CI to Xcode_27.
  (Same applies to uzmini-cenu and virtuve.)
- ⚠️ **Pricing after 1 Jan 2027 undecided.** Currently free, promoted as "free until
  1 Jan 2027". Decide: stay free, or introduce pricing (keep brand rules — no ads/dark patterns).
- 🧹 Keep the i18n audit (`scratchpad/i18n_audit.mjs`) in the pre-release checklist for any new strings.

## Done (shipped & in flight)

- ✅ **v1.0.0** — first release: swipe sessions, review, deletion, EN/LV, public site.
- ✅ **v1.1.0** (live) — On This Day + daily local reminder; Favourites.
- ✅ **v1.1.1** (live) — listing refresh (free-until-2027 promo, subtitle).
- ✅ **v1.2.0** (TestFlight) — Duplicates & similar; rating prompt; On This Day widget.
- ✅ **v1.3.0** (TestFlight, App Store next):
  - ✅ 37 in-app languages with correct plural grammar + RTL + searchable picker.
  - ✅ 13-market localized App Store listings prepared (`asc-localize.mjs`).
  - ✅ Incremental/background duplicate scan (results stream in; keeps running off-screen).
  - ✅ Swipe-to-sort a duplicate group in the familiar deck.
  - ✅ Balanced, equal-width group actions.
  - ✅ Pre-release quality pass (i18n `_many` fix for ca/es/fr/it/pt; scan error-recovery; progress-counter hardening; stable list order during scan).
- ✅ **Designer redesign brief** prepared and delivered.
