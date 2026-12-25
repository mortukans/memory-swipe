# Memory Swipe — Project Documentation

> **LV:** Šis ir projekta pārskats — kas ir lietotne, kā tā uzbūvēta, kā to būvē un
> izdod, un kādas funkcijas tajā ir. Dizaina sistēma → [design-handoff](design-handoff/),
> brenda vadlīnijas → [BRANDBOOK.md](BRANDBOOK.md), plāni → [ROADMAP.md](ROADMAP.md).

_Last updated: 2026-12-06 (v1.3.0)._

## 1. What it is

**Memory Swipe: Photo Cleanup** is a free iOS app for cleaning up and rediscovering your
own photo library. You swipe through your photos and videos one at a time — **swipe right
to keep, left to set aside** — then review and confirm before anything is deleted. It also
surfaces memories ("On This Day") and finds **duplicates & near-identical shots** so you
can clear them fast.

**Core principle: fully on-device.** No accounts, no uploads, no backend. Nothing ever
leaves the phone; deletion always goes through the native iOS Photos confirmation.

- **Platform:** iOS (iPhone, portrait, no iPad).
- **Audience:** everyday iPhone owners with large, messy libraries. International — ships in **37 languages** (incl. RTL).
- **Price:** free (free until 1 Jan 2027 is promoted; pricing after that is undecided — see roadmap).

## 2. Identity & accounts

| | |
|---|---|
| On-device name | `Memory Swipe` |
| App Store name | `Memory Swipe: Photo Cleanup` ("Memory Swipe" alone was taken) |
| Bundle id | `com.mortukans.memoryswipe` (widget: `com.mortukans.memoryswipe.widget`) |
| Apple Team | `QTWDCAAT9P` |
| ASC app id | `6818539794` |
| ASC API key | `VT9T8N85PX` / issuer `5cb73313-0bc9-4f59-ab41-723263fae956` (`.p8` reused from Uzmini Cenu) |
| Repo | `github.com/mortukans/memory-swipe` (branch `master`), local `D:\VM Linux 2\PROJECTS\memory-swipe` |
| TestFlight | Internal group "Internal Testers" → martins.mortukans@icloud.com (auto-distribution) |
| Public site | https://mortukans.github.io/memory-swipe/ (+ /privacy/, /support/) |

## 3. Tech stack

- **Expo SDK 57** · React Native 0.86 · React 19 · **TypeScript** (strict).
- **expo-router** (file-based; tabs group + custom CapsuleNav) · **Zustand** state.
- **Reanimated 4** + **react-native-gesture-handler** (swipe deck & motion).
- **expo-image** (photos), **expo-video** (videos), **expo-sqlite** (decisions + fingerprint cache).
- **expo-media-library** (PhotoKit; read + delete only — never add/save).
- **expo-haptics**, **expo-notifications** (local only), **expo-store-review**.
- **i18next** + **react-i18next** + `@formatjs` PluralRules polyfill (Hermes lacks `Intl.PluralRules`).
- **@bacons/apple-targets** (WidgetKit "On This Day" widget).
- Tests: **Vitest** (pure logic). Web verification: Playwright + a dev-server preview.

## 4. Architecture / code map

```
app/                       expo-router screens
  (tabs)/ index·library·review   3-tab capsule nav (Discover · Library · Review)
  swipe.tsx                the session deck (keep/remove/skip/undo)
  similar.tsx              Duplicates & similar
  session-end.tsx          end-of-session summary
  language.tsx             37-language picker
  settings.tsx · welcome.tsx
src/
  state/        Zustand stores: library, session, queue, similar, settings, instances
  review/       pure review state machine + buildSessionOrder (unit-tested)
  collections/  pure collection logic (months, on-this-day, filters, ordering)
  similar/      duplicate detection: core.ts (dHash, grouping) + fingerprint.ts (native)
  media/        PhotoKit adapter + types
  storage/      SQLite persistence (reviews, fingerprints) + types
  notifications/ local reminders (On This Day)
  review/rating*  App Store rating prompt rules
  i18n/         index.ts (loader) + languages.ts (registry) + locales/<code>.json ×37
  ui/           design-system components, theme tokens, haptics, formatting
targets/widget/ WidgetKit extension (SwiftUI)
locales/        native Info.plist permission strings per language + manifest.json
tools/          release & asset scripts (see §6)
docs/           this file, brandbook, roadmap, design-handoff
```

### How duplicate detection works (`src/similar/`)
1. **Candidate sets** — comparing every photo to every other is too slow, so we only
   compare within "moments" (shots ≤60s apart, chunked to ≤40) plus exact copies (same
   capture-second + pixel size) anywhere.
2. **Fingerprint** — a 64-bit difference hash (dHash) of a 9×8 grayscale thumbnail,
   cached in SQLite keyed by the asset's modification time (so re-scans are fast).
3. **Grouping** — union-find on Hamming distance; a group is a "duplicate" when all
   members are near-identical (≤3), else "similar" (≤10). Best shot = favourite >
   resolution > newest.
4. **Incremental scan** — sets are fingerprinted one at a time and groups appear on
   screen as they're found; the scan keeps running when you leave the screen.

### Safety model (do not weaken)
Left swipe only **queues** a candidate. Deletion happens only from **Review**, through the
**native iOS delete dialog**. Decisions persist by stable asset id **before** the session
advances. **Undo** restores an uncommitted decision (never an OS-deleted item). "Space
freed" is only ever shown as an estimate until actually reclaimed.

## 5. Features

- Swipe sessions: random/Discover, by **month**, by **album**, photos/videos/short/long filters.
- **On This Day** — same calendar day in past years (Discover tile + optional daily local reminder).
- **Duplicates & similar** — incremental on-device scan; per group: set-aside, **Sort** (swipe the group in the deck), or skip.
- **Favourites** — heart a photo (writes to Photos Favourites); excluded by default, optional include.
- **Review** — grid of set-aside items with restore/keep-all before deletion.
- **On This Day WidgetKit widget** (home screen).
- **Rating prompt** — after the 3rd completed session with ≥1 kept, ≥120-day gap.
- **37 languages** with correct plural grammar + RTL; full-screen searchable picker.
- Light / Dark / System themes; haptics, motion, short-video threshold settings.
- Accessibility: VoiceOver actions + announcements, Dynamic Type, Reduce Motion/Transparency.

## 6. Build & release pipeline

- **CI:** GitHub Actions macOS runner → `expo prebuild` → **fastlane** (ASC API key, no password) → pilot upload to TestFlight. **Build number = GitHub run number.**
  - Trigger: `gh workflow run "iOS → TestFlight" --repo mortukans/memory-swipe --ref master`
- **Release scripts (`tools/`):** run with Node.
  - `asc-status.mjs` — read-only version/build/submission status.
  - `asc-submit.mjs` — submit the Prepare-for-Submission version to review.
  - `asc-marketing.mjs` — EN listing + `promo`/`version` commands.
  - `asc-localize.mjs <version>` — create an editable version + apply localized subtitle/keywords/promo/description for 13 markets.
  - `gen-assets.mjs` — icon/splash generation. `screenshots/` — Playwright App Store screenshots.
- **CI plugins (`tools/ci/`):**
  - `with-local-notifications-only.js` — strips the `aps-environment` (push) entitlement expo-notifications adds (our App Store profile has no Push; must run AFTER 'expo-notifications' since config mods run in reverse).
  - `patch-podfile.rb` — Podfile tweaks.

### Key gotchas (learned the hard way)
- `package.json` has `"overrides": { "typescript": "$typescript" }` — CI npm 10 vs @bacons' older @expo deps.
- GitHub macOS runners sometimes fail "not acquired by Runner" → just re-run.
- The **expo-localization** plugin's `supportedLocales` **overrides** `CFBundleLocalizations` — both are set from `locales/manifest.json` (37).
- Latvian (`lv`) is **not** an App Store listing locale (API rejects it) — in-app only.
- App Privacy, Mac/Vision availability, EU trader status: ASC **web UI only** (no public API).
- Pre-release i18n gate: `scratchpad/i18n_audit.mjs` validates key/placeholder/plural-category parity across all 37 locales via ICU.

## 7. Release history

| Version | State | Highlights |
|---|---|---|
| 1.0.0 | shipped | First release; swipe sessions, review, deletion, EN/LV. |
| 1.1.0 | **live** | On This Day + daily reminder; Favourites button. |
| 1.1.1 | **live** | Listing refresh (free-until-2027 promo, subtitle). |
| 1.2.0 | TestFlight | Duplicates & similar, rating prompt, On This Day widget. |
| 1.3.0 | **live** (build 21) | 37 languages; incremental/background duplicate scan; swipe-to-sort a group; balanced group actions; pre-release quality pass. |
| 1.3.1 | TestFlight | Deletion-safety fixes (undo/restore always win, favourites and last copy protected in groups), widget year count, day change. |

## 8. Testing & quality

- `npx tsc --noEmit` (strict) and `npx vitest run` (pure logic, plus `deletionSafety.test.ts` for every path that queues or deletes) gate every change.
- Multi-agent reviews at major milestones (logic/safety, design/a11y, iOS/App Store readiness, localization).
- Privacy manifest declares no tracking, nothing collected (see `app.config.ts`).
- Deferred tech debt: **Xcode 27 / iOS 27 SDK** migration required before **April 2027** (ITMS-90725).
