---
trigger: always_on
description: Mandatory one-line website sync status check after any D-Deck update, bug fix, feature addition, or release.
---

# Website Portal Sync Check (`d-deck-website`)

At the end of every response covering code changes, bug/glitch/error fixes, new features, or new releases for D-Deck, include a short **one-line confirmation** at the bottom telling the user whether they need to message the `d-deck-website` chat:

1. **Needs Website Update** ONLY if:
   - App UI, Desktop Widget layout, theme list, or major user-facing features changed in a way that affects Hero/Proof/Studio demos on the website.
   - A brand-new OS platform launches (**macOS**, **iOS**, or **Linux**) so live download buttons replace `"Coming"` cards in `DownloadHub.tsx`.
   - Output one line: `Website Update: Needed — tell your website chat to check the D-Deck repo and update the site (<short reason>).`

2. **No Website Update Needed** for routine bug fixes, glitch/error fixes, patch updates, or Windows/Android rebuilds/releases (the website automatically displays new GitHub releases live via `/api/release` and GitHub's API):
   - Output one line: `Website Update: No need to update — the website automatically shows this release from GitHub.`
