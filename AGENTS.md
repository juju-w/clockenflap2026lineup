# Interactive lineup website

- This directory is a standalone public project, separate from the older prediction workspace.
- Preserve the typography-led poster, English default, bilingual profiles, day filters and wishlist.
- Use classic ES2017 scripts, local relative asset paths and no runtime dependencies/network requests.
- Keep browser clipboard/download code only in platform-web.js. The offline bundle includes platform-xhs.js instead; native APIs must match the official documented bridge contract.
- No fake stage assignments, start/end times, maps or conflict detection before official information exists.
- Add a Schedule subtab only when the schedule module has verified official data. Reuse artist IDs, wishlist state and the Canvas export path.
- Before changes ship: run node scripts/check.js; check JS syntax; build both targets with python3 scripts/build.py web/xhs; verify desktop and mobile UI.
- Browser smoke tests and static audits do not establish Chrome 61 or Xiaohongshu real-device compatibility.
- License code under MIT; do not claim third-party photographs/artwork are MIT licensed.

## Reusable festival template

- `festival-config.js` preserves the Clockenflap deployment and its legacy storage keys. Keep those keys unchanged.
- New festivals use their own `examples/<name>/festival.json`, `artists.json`, optional `schedule.json` and local assets. Read `docs/FESTIVAL-TEMPLATE.md`.
- Keep names, calendar dates, theme, public URLs, map provenance and module switches out of renderers. `festival.js` is the shared configuration boundary.
- Build both main targets and the two-day demo, run `node scripts/check.js`, and test module-disabled and overnight cases before shipping generic changes.
- `scripts/package_template.py` exports the reusable source without third-party Clockenflap artwork. Fictional demo data must remain clearly marked in pages and share images.
