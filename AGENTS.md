# D-Deck Workspace Rules

## Mandatory Closing Check: Website Portal Sync (`d-deck-website`)

Whenever finishing an update, new feature, bug/glitch/error fix, or release in this repository, you MUST conclude with a clear **one-line website sync statement** telling the user whether they need to notify the `d-deck-website` chat:

- **Website Update Needed** — ONLY when:
  1. The app's UI layout, compact widget layout, themes (e.g. beyond the 12 themes), or major visible capabilities change such that interactive Hero/Proof/Studio website demos should be updated.
  2. A brand-new platform ships (**macOS `.dmg`**, **iPhone / iOS `.ipa`**, or **Linux `.AppImage`**) so `DownloadHub.tsx` can wire it from `"Coming"` to a live download button.
  - Conclude with one clear line, for example:
    `Website Update: Needed — tell the website chat to check the D-Deck repo and update for the new UI/features/platform.`

- **No Website Update Needed** — For routine patches, bug fixes, glitch/error fixes, version fixes, and Windows/Android releases (`v3.0.x`), because the live portal automatically fetches the latest GitHub Release via `/api/release` and GitHub's API (`releaseFallback.ts` is offline-only).
  - Conclude with one clear line, for example:
    `Website Update: No need to update — the live portal automatically pulls new Windows and Android releases from GitHub.`

## Product & Communication Standards

- Official studio brand: **Code & Chaos** (`https://codeandchaos.dpdns.org/`), repository `codeandchaos-studio/D-Deck`.
- Keep all app UI, release notes, and documentation strictly free of any AI wording, AI templates, or generic placeholder data.
- Write `RELEASE_NOTES.md` highlights in clear, everyday language anyone can understand (avoid technical developer jargon).
