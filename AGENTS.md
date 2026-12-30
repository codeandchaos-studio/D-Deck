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

## Mandatory Closing Check: Microsoft Store Update (`9P1PFNB1KKRX`)

Because Microsoft Store releases are submitted **manually** via Partner Center (never auto-published by CI), whenever finishing a new version, release, or Windows build, you MUST also conclude right below `Website Update:` with a `Store Update:` section:

- **Store Update Needed** — Whenever a new Windows version or `.msix` release (`D-Deck-Store-<version>.msix`) is built or released:
  - Output:
    `Store Update: Needed — upload D-Deck-Store-<version>.msix manually to Microsoft Partner Center.`
  - Followed by the exact quick checklist:
    1. Download `D-Deck-Store-<version>.msix` from the GitHub Release (or take it from `release/windows/`).
    2. Open **Microsoft Partner Center** (`https://partner.microsoft.com/dashboard/products/9P1PFNB1KKRX`) -> **Update** (New submission).
    3. Go to **Packages**, remove the previous `.msix`, drag-and-drop `D-Deck-Store-<version>.msix`, and click **Save**.
    4. Go to **Store listings** -> **English (United States)**, update **What's new in this version**, and click **Save**.
    5. Review **Submission Options** (notes if needed) and click **Submit to the Store**.

- **No Store Update Needed** — For non-release edits, Android-only changes, docs/CI changes, or when no new Windows `.msix` package version was built:
  - Conclude with one clear line:
    `Store Update: No need to update — no new Windows Store (.msix) version was released.`

## Product & Communication Standards

- Official studio brand: **Code & Chaos** (`https://codeandchaos.dpdns.org/`), repository `codeandchaos-studio/D-Deck`.
- Keep all app UI, release notes, and documentation strictly free of any AI wording, AI templates, or generic placeholder data.
- Write `RELEASE_NOTES.md` highlights in clear, everyday language anyone can understand (avoid technical developer jargon).
