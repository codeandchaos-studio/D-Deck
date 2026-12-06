import type { UpdateInfo } from '../types';
import pkg from '../../package.json';

const REPO = 'codeandchaos-studio/D-Deck';
export const APP_VERSION: string = (pkg.version || '3.0.0').replace(/^v/, '').trim();

function compareSemver(v1: string, v2: string): number {
  const clean1 = (v1 || '').replace(/^v/, '').trim();
  const clean2 = (v2 || '').replace(/^v/, '').trim();
  const p1 = clean1.split('.').map((n) => parseInt(n, 10) || 0);
  const p2 = clean2.split('.').map((n) => parseInt(n, 10) || 0);

  for (let i = 0; i < 3; i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

export async function checkUpdates(): Promise<UpdateInfo> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });

    if (!res.ok) {
      return {
        available: false,
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        releaseName: '',
        releaseNotes: '',
        publishedAt: '',
        downloadUrl: `https://github.com/${REPO}/releases/latest`,
      };
    }

    const data = await res.json();
    const latestVersion = (data.tag_name || '').replace(/^v/, '');
    const isNewer = compareSemver(latestVersion, APP_VERSION) > 0;

    let installerUrl = '';
    let portableUrl = '';
    let androidApkUrl = '';

    if (Array.isArray(data.assets)) {
      for (const asset of data.assets) {
        const name = (asset.name || '').toLowerCase();
        if (name.includes('setup') && name.endsWith('.exe')) {
          installerUrl = asset.browser_download_url;
        } else if (name.includes('portable') && name.endsWith('.exe')) {
          portableUrl = asset.browser_download_url;
        } else if (name.endsWith('.apk')) {
          androidApkUrl = asset.browser_download_url;
        }
      }
    }

    return {
      available: isNewer,
      currentVersion: APP_VERSION,
      latestVersion,
      releaseName: data.name || `D-Deck v${latestVersion}`,
      releaseNotes: data.body || 'New enhancements and stability improvements.',
      publishedAt: data.published_at || new Date().toISOString(),
      downloadUrl: data.html_url || `https://github.com/${REPO}/releases/latest`,
      installerUrl: installerUrl || data.html_url,
      portableUrl: portableUrl || data.html_url,
      androidApkUrl: androidApkUrl || data.html_url,
    };
  } catch {
    return {
      available: false,
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      releaseName: '',
      releaseNotes: '',
      publishedAt: '',
      downloadUrl: `https://github.com/${REPO}/releases/latest`,
    };
  }
}
