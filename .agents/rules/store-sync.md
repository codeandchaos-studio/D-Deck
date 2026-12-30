---
trigger: always_on
description: Mandatory Microsoft Store manual submission reminder and checklist after any D-Deck version, Windows build, or release.
---

# Microsoft Store Manual Update Check (`9P1PFNB1KKRX`)

D-Deck builds `D-Deck-Store-<version>.msix` in GitHub Releases, but Microsoft Store publishing is always done **manually** by the user in Partner Center.

At the end of every response covering code changes, bug fixes, features, Windows builds, or new releases for D-Deck, include a clear `Store Update:` line (right after `Website Update:`):

1. **Needs Store Update** whenever a new Windows version or `D-Deck-Store-<version>.msix` build/release is produced:
   - Output `Store Update: Needed — upload D-Deck-Store-<version>.msix manually to Microsoft Partner Center.` followed by this short checklist:
     1. Download `D-Deck-Store-<version>.msix` from the GitHub Release *(or `release/windows/`)*.
     2. Open **Microsoft Partner Center** (`https://partner.microsoft.com/dashboard/products/9P1PFNB1KKRX`) -> click **Update** *(new submission)*.
     3. Under **Packages**, remove the older `.msix`, upload `D-Deck-Store-<version>.msix`, verify `Windows 10/11 Desktop` is checked, and click **Save**.
     4. Under **Store listings** -> **English (United States)**, update **What's new in this version** and click **Save**.
     5. Check **Submission Options** and click **Submit to the Store**.

2. **No Store Update Needed** when no new Windows `.msix` version was built or released (e.g., docs/CI/Android-only changes):
   - Output one line: `Store Update: No need to update — no new Windows Store (.msix) version was released.`
