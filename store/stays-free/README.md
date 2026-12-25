# "Stays free" texts: remove "FREE until 1 January 2027"

**Not published. Waiting for the owner's yes.** Run from the repo root.

1. Promotional text, 13 languages. Live at once, no App Review:
   `node tools/asc-stays-free.mjs promo --publish`
2. Website. Goes live about a minute after the push:
   `cp store/stays-free/site-index.html site/index.html && git add site/index.html && git commit -m "site: free, without a date" && git push origin master`
3. First line of the description, 13 languages. Apple only allows this with a new app version, so it needs App Review:
   `node tools/asc-stays-free.mjs description 1.3.1 --publish`, then `node tools/asc-submit.mjs`

Without `--publish` the script only shows before and after.

The old text also sits in `tools/asc-localize.mjs` and `tools/asc-marketing.mjs`. Do not run those after
publishing, they would put the date back. `docs/` (BRANDBOOK, PROJECT, ROADMAP) mentions it for internal use only.
If the app will NOT stay free, use none of this.
