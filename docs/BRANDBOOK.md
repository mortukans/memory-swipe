# Memory Swipe — Brandbook

> **LV:** Šīs ir brenda vadlīnijas — kā lietotnei jāizskatās, jāskan un jājūtas.
> Tehniskie tokeni (precīzas krāsas, izmēri) → [design-handoff/tokens.json](design-handoff/tokens.json).
> Pilnā dizaina sistēma → [design-handoff/DESIGN-HANDOFF.md](design-handoff/DESIGN-HANDOFF.md).

_Last updated: 2026-12-06. Design theme: "Room for more"._

## 1. Brand essence

**Memory Swipe helps you lighten your photo library and rediscover your memories — calmly,
privately, and in your own time.**

It is a personal photo collection, **not** a storage dashboard. The feeling is warm,
unhurried, and trustworthy: tidying a drawer of printed photos, not running a disk cleaner.

- **One-liner:** Swipe to clean up and rediscover your photos.
- **Promise:** A lighter library and found memories — without ever uploading a thing.

## 2. Positioning

| | |
|---|---|
| Category | Photo & video utility (cleanup + rediscovery) |
| For | Everyday iPhone owners with overflowing, messy libraries |
| Against | Cloud "cleaner" apps with accounts, ads, paywalls, and scare tactics |
| Differentiator | **Fully on-device & private**, honest about results, calm not pushy |

## 3. Personality & voice

**Personality:** warm, honest, quietly confident, respectful. A calm friend helping you
tidy — never nagging, never alarmist, never salesy.

**Voice & tone**
- **Plain and human.** Short sentences. Say what a thing does.
- **Calm, never pressuring.** No "Clean now!", no fake urgency, no streak-shaming, no guilt.
- **Honest.** Never claim space freed before it is; use "estimated" / "up to 30 days".
- **Encouraging, lightly.** Celebrate real wins; keep everyday moments quiet.
- **Sentence case** everywhere. No ALL CAPS, no exclamation spam, no emoji in UI copy.

**Do / Don't**
| Do | Don't |
|---|---|
| "Set aside 4" | "DELETE 4 NOW!" |
| "Freed about 420 MB" | "You freed 420 MB!!!" (before it's reclaimed) |
| "You've revisited this chapter" | "You failed to finish!" |
| "Nothing leaves your device" | "Secure cloud backup" (we have none) |

## 4. Name usage

- Product name is **Memory Swipe** (App Store: *Memory Swipe: Photo Cleanup*).
- Always two words, both capitalised: "Memory Swipe". Never "MemorySwipe", "Memoryswipe", or all caps.
- "Room for more" is the internal **design theme**, not a product name — don't surface it to users.

## 5. Logo & app icon

- Current icon: `assets/icon.png` (adaptive background `#F5F2E9`). Splash: `assets/splash-icon.png`.
- Keep the icon simple, warm, and legible at small sizes; it must read on both light and dark home screens.
- Don't stretch, recolor outside the palette, add drop shadows, or place it on busy backgrounds.

## 6. Color

The signature is **warm paper + ink type + one lime accent**, with a small terracotta mark
for character. Every color is defined for **light and dark** (source of truth: `tokens.json`).

**Light**
| Role | Hex | Use |
|---|---|---|
| Background | `#F5F2E9` | App canvas (warm paper) |
| Text / ink | `#242A25` | Primary text, filled primary buttons |
| Secondary | `#5F675E` | Supporting text (darkened from `#697068` for contrast) |
| Surface | `#FFFEF8` | Cards, tiles, sheets |
| Accent (lime) | `#D8ED91` | The one accent — keep decisions, highlights |
| Destructive | `#C04E31` | Terracotta — the real delete step only |
| Line | `#DCDED2` | Hairlines, borders |

**Dark**
| Role | Hex |
|---|---|
| Background | `#202720` |
| Text | `#F3F1E7` |
| Secondary | `#B6BEAC` |
| Surface | `#36402F` |
| Accent | `#D8ED91` |
| Line | `#495142` |

**Rules**
- **One accent.** Lime is the only accent — don't introduce new brand colors.
- **Text on lime is always ink (`#242A25`), never white.**
- **Destructive is not decorative.** Terracotta appears only for the genuine delete action.
- **Never recolor photos.** Images sit on a neutral surface; dark mode must not tint them.
- Verify contrast (WCAG AA) for every text/background pair in both modes.

## 7. Typography

- **System SF Pro** (iOS). No custom font download. Use SF Symbols for icons.
- Respect **Dynamic Type**; never shrink text to fit — shrink decoration first, then scroll.

| Style | Size / weight | Use |
|---|---|---|
| Hero | 52 / regular, tracking −2, lh 54 | Discovery headline |
| Title | 34 / regular | Section titles |
| Heading | 18 | Sub-headers |
| Body | 16 / regular | Body copy |
| Label | 16 / semibold | Buttons, controls |
| Meta | 12–13 | Dates, counts |
| Eyebrow | 11 / semibold | Small caps-ish labels (don't over-track) |

## 8. Layout & components

- Base spacing unit **4pt**; page inset **20pt**.
- Radius: print **11**, tile **20**, button **22**, nav capsule **28**.
- Tap targets: min **44pt**; primary CTA **56pt**; session decision controls **60pt** with visible labels.
- Navigation: a **three-item bottom capsule** — Discover · Library · Review (with a pending-review count).
- Buttons: **ink** (primary), **lime** (keep/positive, ink text), **terracotta** (destructive only), **ghost/outline** (secondary). In a row of peer actions, keep them equal width and let **color** carry hierarchy.
- The photo being decided is shown **aspect-fit, never cropped** (album covers may crop).

## 9. Motion

Motion expresses decisions; it never shows off.
- Kept photos settle right; set-aside photos move left into a reversible queue.
- Drag follows the finger (rotation clamp ±12°); commit flies past the edge (~240ms); snap-back ~300ms spring.
- The **session ribbon** records each decision as a segment (sage keep / terracotta remove / neutral skip) — it records a session, not a score.
- **No confetti on every swipe, no continuous particles.** Save bigger celebration for real milestones; keep per-action feedback fast and subtle.
- Always provide a **Reduce Motion** fallback (quick crossfade or instant state).
- One light haptic on crossing the commit threshold + one soft confirm on commit (respect "haptics off").

## 10. Imagery

- The hero imagery is the user's **own photos** (and the "floating print stack" motif).
- Demo/marketing art lives in `design-handoff/assets/*.svg` — never ship personal demo photos as content.
- Keep a neutral surface behind photos; don't overlay heavy gradients or filters on user content.

## 11. Localization

- Ships in **37 languages** incl. RTL (Arabic, Hebrew, Persian). Text renders RTL; the
  keep=right / set-aside=left **gesture stays fixed** by product decision, surrounding layout mirrors.
- Design for **text expansion** (~30–40% longer in some languages); never bake text into images.
- Plural grammar must be correct per language (handled via i18next + ICU categories).

## 12. App Store presence

- Name: *Memory Swipe: Photo Cleanup*. Subtitle: *Free Photo Cleaner & Memories* (30-char limit; "Free" kept out of the name per Apple guideline 2.3.7).
- Promote **free until 1 Jan 2027** in promo text/description (not in the name).
- Screenshots: warm, calm, show real-feeling photos and the swipe + duplicates + review flows. Source: `tools/screenshots`.

## 13. What the brand is **not**

No ads. No account walls. No paywalls or premium gates. No cloud upload. No fake scarcity,
streak-shaming, or misleading "space saved" claims. No loud, gamified-casino feel. Playful
is welcome (see the redesign direction) — manipulative is not.
