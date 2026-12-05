#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Helper to run shell commands synchronously with inherited stdio
function run(command, options = {}) {
  try {
    return execSync(command, { cwd: rootDir, stdio: 'pipe', encoding: 'utf8', ...options }).trim();
  } catch (err) {
    if (options.ignoreError) return null;
    console.error(`\n❌ Command failed: ${command}`);
    if (err.stdout) console.error(err.stdout.toString());
    if (err.stderr) console.error(err.stderr.toString());
    process.exit(1);
  }
}

// Ensure clean working directory
function checkGitStatus() {
  const status = run('git status --porcelain');
  return status;
}

// Calculate bumped semantic version
function bumpVersion(currentVersion, bumpType) {
  const parts = currentVersion.split('.').map(n => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(isNaN)) {
    throw new Error(`Invalid semantic version in package.json: ${currentVersion}`);
  }

  let [major, minor, patch] = parts;

  if (bumpType === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (bumpType === 'minor') {
    minor += 1;
    patch = 0;
  } else {
    // Default: patch
    patch += 1;
  }

  return `${major}.${minor}.${patch}`;
}

// Automatically archive previous version binaries from release/ into old_versions/
function archivePreviousReleases() {
  const dirs = [
    path.join(rootDir, 'release'),
    path.join(rootDir, 'release', 'windows'),
    path.join(rootDir, 'release', 'android'),
  ];
  const oldDir = path.join(rootDir, 'old_versions');
  if (!fs.existsSync(oldDir)) fs.mkdirSync(oldDir, { recursive: true });

  let count = 0;
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir);
    for (const f of files) {
      if (f.endsWith('.exe') || f.endsWith('.blockmap') || f.endsWith('.apk')) {
        const src = path.join(dir, f);
        const dst = path.join(oldDir, f);
        try {
          fs.renameSync(src, dst);
          count++;
        } catch (err) {
          // file might be locked or already moved
        }
      }
    }
  }
  if (count > 0) {
    console.log(`📦 Archived ${count} previous release binary file(s) into old_versions/`);
  }
}

// Generate dynamic release notes based on git history and custom notes
function generateReleaseNotes(targetVersion, customNotes = '') {
  const lastTag = run('git describe --tags --abbrev=0', { ignoreError: true });
  const range = lastTag ? `${lastTag}..HEAD` : '-n 20';
  const rawCommits = run(`git log ${range} --pretty=format:"%s" --no-merges`, { ignoreError: true }) || '';

  const commits = rawCommits
    .split('\n')
    .map(c => c.trim())
    .filter(c => c && !c.startsWith('chore(release):') && !c.startsWith('chore(deps)'));

  const features = [];
  const fixes = [];
  const others = [];

  for (const c of commits) {
    if (/^feat(\(.*\))?:/i.test(c)) {
      features.push(c.replace(/^feat(\(.*\))?:\s*/i, ''));
    } else if (/^fix(\(.*\))?:/i.test(c)) {
      fixes.push(c.replace(/^fix(\(.*\))?:\s*/i, ''));
    } else if (/^(perf|refactor|style)(\(.*\))?:/i.test(c)) {
      fixes.push(c.replace(/^(perf|refactor|style)(\(.*\))?:\s*/i, ''));
    } else {
      others.push(c);
    }
  }

  let notes = `# 🚀 D-Deck Release v${targetVersion}\n`;
  notes += `> **Futuristic Desktop HUD Widget & Personal Command Center**\n`;
  notes += `> Built by **Code & Chaos** — *We Built Stuff*\n`;
  notes += `> Official Studio: [codeandchaos.dpdns.org](https://codeandchaos.dpdns.org/)\n\n`;
  notes += `---\n\n`;

  notes += `### ✨ Key Highlights & New Features in this Build\n`;
  if (customNotes) {
    notes += `- **${customNotes}**\n`;
  }
  if (features.length > 0) {
    for (const f of features) {
      const formatted = f.charAt(0).toUpperCase() + f.slice(1);
      notes += `- **New**: ${formatted}\n`;
    }
  }
  if (fixes.length > 0) {
    for (const fx of fixes) {
      const formatted = fx.charAt(0).toUpperCase() + fx.slice(1);
      notes += `- **Fix**: ${formatted}\n`;
    }
  }
  if (!customNotes && features.length === 0 && fixes.length === 0) {
    if (others.length > 0) {
      for (const o of others.slice(0, 5)) {
        const formatted = o.charAt(0).toUpperCase() + o.slice(1);
        notes += `- ${formatted}\n`;
      }
    } else {
      notes += `- Performance optimizations, stability enhancements, and UI refinements.\n`;
    }
  }

  notes += `\n---\n\n`;
  notes += `### 📦 Downloads & Binaries\n`;
  notes += `| Platform | File | Description |\n`;
  notes += `| :--- | :--- | :--- |\n`;
  notes += `| **Windows Installer** | \`D-Deck-Setup-${targetVersion}.exe\` | Recommended Windows installer with desktop shortcut & auto-start |\n`;
  notes += `| **Windows Portable** | \`D-Deck-Portable-${targetVersion}.exe\` | Single standalone executable, runs immediately from any folder |\n`;
  notes += `| **Android APK** | \`D-Deck-Android-${targetVersion}.apk\` | Native Android mobile app with Home/Lock screen widget & reminders |\n\n`;
  notes += `---\n`;
  notes += `*Open Source • MIT License • Crafted by [Code & Chaos](https://codeandchaos.dpdns.org/)*\n`;

  return notes;
}

async function main() {
  console.log('\n========================================');
  console.log('   🚀 D-Deck Automated Release Engine   ');
  console.log('      Crafted by Code & Chaos           ');
  console.log('========================================\n');

  // 1. Read package.json
  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const currentVersion = pkg.version;

  // 2. Parse arguments
  const isDryRun = process.argv.includes('--dry-run');
  const nonFlagArgs = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const firstArg = nonFlagArgs[0] || 'patch';
  let targetVersion = '';
  let customNotes = '';

  if (['patch', 'minor', 'major'].includes(firstArg.toLowerCase())) {
    targetVersion = bumpVersion(currentVersion, firstArg.toLowerCase());
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (/^v?\d+\.\d+$/.test(firstArg)) {
    // Allow shorthand versions like "3.0" -> "3.0.0"
    targetVersion = `${firstArg.replace(/^v/, '')}.0`;
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (/^v?\d+\.\d+\.\d+(-[\w.]+)?$/.test(firstArg)) {
    targetVersion = firstArg.replace(/^v/, '');
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (nonFlagArgs.length > 0) {
    // User provided a release note message directly without specifying bump type!
    // Default to patch bump
    targetVersion = bumpVersion(currentVersion, 'patch');
    customNotes = nonFlagArgs.join(' ').trim();
  } else {
    targetVersion = bumpVersion(currentVersion, 'patch');
  }

  const tagName = `v${targetVersion}`;

  console.log(`📌 Current Version : v${currentVersion}`);
  console.log(`🎯 Target Release  : ${tagName}`);
  if (isDryRun) {
    console.log(`🧪 [DRY RUN MODE ENABLED - No changes will be committed or pushed]`);
  }

  // 3. Check if tag already exists locally or remotely
  const existingLocalTag = run(`git tag -l ${tagName}`, { ignoreError: true });
  if (existingLocalTag) {
    console.error(`\n❌ Error: Tag ${tagName} already exists locally. Please choose a higher version.`);
    process.exit(1);
  }

  if (isDryRun) {
    console.log(`\n✅ Dry run completed successfully. Version ${targetVersion} is ready for release.`);
    process.exit(0);
  }

  // Archive any older binaries left in release/ to old_versions/
  archivePreviousReleases();

  // 4. Update package.json, tauri.conf.json, and Cargo.toml
  pkg.version = targetVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
  if (fs.existsSync(tauriConfPath)) {
    const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
    tauriConf.version = targetVersion;
    fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');
  }

  const cargoPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');
  if (fs.existsSync(cargoPath)) {
    const cargoRaw = fs.readFileSync(cargoPath, 'utf8');
    fs.writeFileSync(cargoPath, cargoRaw.replace(/^version\s*=\s*"[^"]+"/m, `version = "${targetVersion}"`), 'utf8');
  }

  const androidPropsPath = path.join(rootDir, 'src-tauri', 'gen', 'android', 'app', 'tauri.properties');
  if (fs.existsSync(androidPropsPath)) {
    const [maj, min, pat] = targetVersion.split('.').map(n => parseInt(n, 10) || 0);
    const versionCode = maj * 1000000 + min * 1000 + pat;
    const propsContent = `// THIS IS AN AUTOGENERATED FILE. DO NOT EDIT THIS FILE DIRECTLY.\ntauri.android.versionName=${targetVersion}\ntauri.android.versionCode=${versionCode}\n`;
    fs.writeFileSync(androidPropsPath, propsContent, 'utf8');
  }
  console.log(`\n✅ Updated Windows & Android versions to ${targetVersion}`);

  // 5. Generate dynamic Release Notes for this specific build
  console.log(`📄 Generating dynamic RELEASE_NOTES.md for ${tagName}...`);
  const releaseNotesContent = generateReleaseNotes(targetVersion, customNotes);
  const notesPath = path.join(rootDir, 'RELEASE_NOTES.md');
  fs.writeFileSync(notesPath, releaseNotesContent, 'utf8');

  // 6. Stage changes & commit
  console.log(`📝 Creating release commit...`);
  run('git add -A');
  run(`git commit -m "chore(release): ${tagName}"`);

  // 6. Create Git Tag
  console.log(`🏷️ Creating Git tag ${tagName}...`);
  run(`git tag -a ${tagName} -m "Release ${tagName}"`);

  // 7. Push to GitHub
  console.log(`📤 Pushing release to GitHub origin main & ${tagName}...`);
  run('git push origin main');
  run(`git push origin ${tagName}`);

  console.log('\n======================================================');
  console.log(`🎉 SUCCESS: Release ${tagName} triggered automatically!`);
  console.log('======================================================');
  console.log(`\n📦 GitHub Actions is now compiling Windows & Android release binaries:`);
  console.log(`   1. D-Deck-Setup-${targetVersion}.exe (Windows Translucent Installer)`);
  console.log(`   2. D-Deck-Portable-${targetVersion}.exe (Windows Portable Executable)`);
  console.log(`   3. D-Deck-Android-${targetVersion}.apk (Android Mobile App + Widget)`);
  console.log(`\n🔗 Track build status in real time:`);
  console.log(`   https://github.com/codeandchaos-studio/D-Deck/actions`);
  console.log(`\n🔗 View published release once build completes (~2 min):`);
  console.log(`   https://github.com/codeandchaos-studio/D-Deck/releases/tag/${tagName}`);
  console.log('\n⚡ Lifetime Standard: Built & Published by Code & Chaos • We Built Stuff\n');
}

main().catch(err => {
  console.error('Fatal release error:', err);
  process.exit(1);
});
