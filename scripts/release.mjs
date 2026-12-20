#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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

function bumpVersion(currentVersion, bumpType) {
  const parts = currentVersion.split('.').map(n => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(isNaN)) {
    throw new Error(`Invalid version in package.json: ${currentVersion}`);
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
    patch += 1;
  }
  return `${major}.${minor}.${patch}`;
}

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
        } catch {}
      }
    }
  }
  if (count > 0) {
    console.log(`📦 Moved ${count} older file(s) into old_versions/`);
  }
}

// Convert technical git commit history into clear, everyday language anyone can understand
function buildPlainLanguageHighlights(commits, customNotes) {
  const lines = new Set();

  if (customNotes) {
    const customParts = customNotes
      .split(/[;|]+/)
      .map(s => s.trim())
      .filter(Boolean);
    for (const part of customParts) {
      const clean = part.charAt(0).toUpperCase() + part.slice(1);
      lines.add(clean.endsWith('.') ? clean : `${clean}.`);
    }
  }

  const joined = commits.join(' ').toLowerCase();

  if (/\b(undo|pin|reorder|drag|completed|drawer)\b/.test(joined)) {
    lines.add('Drag items to reorder lists, pin favorites to the top, tuck finished items into a collapsible Completed section, and recover accidental deletes with a 5-second Undo button.');
  }
  if (/\b(widget sync|tap-to-tick|android widget|lock alarm|alarm)\b/.test(joined)) {
    lines.add('Android Home & Lock Screen widget now syncs tasks instantly and lets you tick items or switch lists right from your home screen, with reliable background reminders.');
  }
  if (/\b(install now|apk|launcher icon|adaptive icon)\b/.test(joined)) {
    lines.add('Fixed the Android app icon and added real download progress with an Install Now button for smoother phone updates.');
  }
  if (/\b(auto-hide|autohide|overlay|desktop)\b/.test(joined)) {
    lines.add('Smart Desktop Widget now hides itself automatically when you open other apps like Chrome or VS Code, and returns cleanly on your desktop or shortcut press.');
  }
  if (/\b(shortcut|shortcuts|hotkey|quick-capture)\b/.test(joined)) {
    lines.add('Customize your own keyboard shortcuts in App Settings to show/hide the widget, switch modes, or capture a quick task anywhere.');
  }
  if (/\b(single-instance|duplicate|tray|minimize)\b/.test(joined)) {
    lines.add('Only one clean D-Deck app runs in the background — clicking the desktop icon or tray icon always brings back your running window without duplicates.');
  }
  if (/\b(backup|restore|import|migrate|data|json)\b/.test(joined)) {
    lines.add('Your tasks and lists stay safely saved in JSON across updates, with one-click backup restore and automatic import from older D-Deck versions.');
  }
  if (/\b(status bar|insets|notch|safe-area|taskbar)\b/.test(joined)) {
    lines.add('Fixed top status bar spacing on Android phones so nothing blocks the top buttons.');
  }
  if (/\b(quiet|volume|snooze)\b/.test(joined)) {
    lines.add('Added master chime volume control, Quiet Hours (Do Not Disturb), and customizable snooze intervals.');
  }
  if (/\b(notes|deck|swipe|tag)\b/.test(joined)) {
    lines.add('Added a fast swipeable Notes Deck for saving quick ideas, reminders, and color-coded note cards right alongside your lists.');
  }
  if (/\b(ram|cpu|memory|power|battery|background|lightweight)\b/.test(joined)) {
    lines.add('Reduced idle Windows background memory and CPU usage so D-Deck stays fast and light while tucked in your system tray.');
  }
  if (/\b(focus|pomodoro|flowtime|countdown|tracker|timer|planner|schedule|board|boards|kanban|subtask)\b/.test(joined)) {
    lines.add('Redesigned D-Deck with Today view, Planner, daily Schedule timeline, Kanban Boards, subtasks, task time tracking, and a full Focus Mode timer (Pomodoro, Countdown, Flowtime).');
  }
  if (/\b(rebuild|ui|theme|themes|design|lime|flutter|dracula|catppuccin|velvet)\b/.test(joined)) {
    lines.add('Complete layout and theme overhaul matching Default Dark, Default Light, Dark Base, Glass, Velvet, Catppuccin Mocha, Dracula, Nord, Everforest, Plainspace, and Zen styles on both Windows and Android.');
  }
  if (/\b(list|lists|movie|movies|task|simple)\b/.test(joined)) {
    lines.add('Easy lists for Movies, Books, Shopping, or daily tasks — just type an item and tick it off. No need to add a date or timer unless you want a reminder.');
  }
  if (/\b(widget|compact)\b/.test(joined)) {
    lines.add('Smaller, cleaner Desktop Widget that takes very little space on your screen.');
  }
  if (/\b(android|mobile|apk|phone)\b/.test(joined)) {
    lines.add('Now available on Android phones with pop-up reminders and a widget for your Home & Lock screen.');
  }
  if (/\b(installer|uninstaller|setup|updater|auto-updater|update)\b/.test(joined)) {
    lines.add('New clean Windows Installer & Uninstaller, plus automatic updates right inside the app.');
  }
  if (/\b(reminder|notification|alarm|alert|sound|custom)\b/.test(joined)) {
    lines.add('Fixed custom alert sounds so your chosen audio file saves and plays reliably on every reminder.');
  }
  if (/\b(icon|logo|tray)\b/.test(joined)) {
    lines.add('Fixed app icon and taskbar tray icon so nothing looks cut off.');
  }
  if (/\b(fix|fixes|bug|clean|speed|fast)\b/.test(joined)) {
    lines.add('General fixes and speed improvements for smoother everyday use.');
  }

  // Include any already-plain human commits if no topic rules matched
  if (lines.size === 0 && commits.length > 0) {
    const techWords = /\b(tauri|rust|cargo|gradle|vite|npm|ci|workflow|script|props|refactor|toml|json|apktool|ndk|sdk)\b/i;
    for (const raw of commits) {
      const cleaned = raw.replace(/^(feat|fix|perf|refactor|style|chore|docs)(\([^)]*\))?:\s*/i, '').trim();
      if (cleaned && !techWords.test(cleaned)) {
        const sentence = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
        lines.add(sentence.endsWith('.') ? sentence : `${sentence}.`);
      }
      if (lines.size >= 5) break;
    }
  }

  if (lines.size === 0) {
    lines.add('App improvements, cleaner layout, and bug fixes for daily use.');
  }

  return Array.from(lines);
}

function generateReleaseNotes(targetVersion, customNotes = '') {
  const lastTag = run('git describe --tags --abbrev=0', { ignoreError: true });
  const range = lastTag ? `${lastTag}..HEAD` : '-n 25';
  const rawCommits = run(`git log ${range} --pretty=format:"%s" --no-merges`, { ignoreError: true }) || '';

  const commits = rawCommits
    .split('\n')
    .map(c => c.trim())
    .filter(c => c && !c.startsWith('chore(release):') && !c.startsWith('chore(deps)') && !c.startsWith('Merge '));

  const highlights = buildPlainLanguageHighlights(commits, customNotes);

  let notes = `# D-Deck v${targetVersion}\n`;
  notes += `> Clean, simple tasks and lists for your computer and phone — 100% offline and private.\n`;
  notes += `> Made by **Code & Chaos** • [codeandchaos.dpdns.org](https://codeandchaos.dpdns.org/)\n\n`;
  notes += `---\n\n`;

  notes += `### ✨ What's New in This Version\n`;
  for (const item of highlights) {
    notes += `- ${item}\n`;
  }

  notes += `\n---\n\n`;
  notes += `### 📥 Downloads\n`;
  notes += `| Device | File | What to Pick |\n`;
  notes += `| :--- | :--- | :--- |\n`;
  notes += `| **Windows (Installer)** | \`D-Deck-Setup-${targetVersion}.exe\` | Best for most Windows computers — installs the app and adds a desktop shortcut |\n`;
  notes += `| **Windows (Portable)** | \`D-Deck-Portable-${targetVersion}.exe\` | Opens right away without installing |\n`;
  notes += `| **Android Phone** | \`D-Deck-Android-${targetVersion}.apk\` | Install on Android phones (includes Home & Lock screen widget + reminders) |\n\n`;
  notes += `---\n`;
  notes += `*Free & Open Source (MIT License) • Built by [Code & Chaos](https://codeandchaos.dpdns.org/)*\n`;

  return notes;
}

async function main() {
  console.log('\n========================================');
  console.log('   D-Deck Automated Release Builder     ');
  console.log('   Code & Chaos                         ');
  console.log('========================================\n');

  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const currentVersion = pkg.version;

  const isDryRun = process.argv.includes('--dry-run');
  const nonFlagArgs = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const firstArg = nonFlagArgs[0] || 'patch';
  let targetVersion = '';
  let customNotes = '';

  if (['patch', 'minor', 'major'].includes(firstArg.toLowerCase())) {
    targetVersion = bumpVersion(currentVersion, firstArg.toLowerCase());
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (/^v?\d+\.\d+$/.test(firstArg)) {
    targetVersion = `${firstArg.replace(/^v/, '')}.0`;
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (/^v?\d+\.\d+\.\d+(-[\w.]+)?$/.test(firstArg)) {
    targetVersion = firstArg.replace(/^v/, '');
    customNotes = nonFlagArgs.slice(1).join(' ').trim();
  } else if (nonFlagArgs.length > 0) {
    targetVersion = bumpVersion(currentVersion, 'patch');
    customNotes = nonFlagArgs.join(' ').trim();
  } else {
    targetVersion = bumpVersion(currentVersion, 'patch');
  }

  const tagName = `v${targetVersion}`;
  console.log(`Current Version : v${currentVersion}`);
  console.log(`New Release     : ${tagName}`);

  const existingLocalTag = run(`git tag -l ${tagName}`, { ignoreError: true });
  if (existingLocalTag) {
    console.error(`\n❌ Error: Tag ${tagName} already exists locally. Delete the old tag or choose a higher version.`);
    process.exit(1);
  }

  const previewNotes = generateReleaseNotes(targetVersion, customNotes);

  if (isDryRun) {
    console.log('\n--- Release Notes Preview ---\n');
    console.log(previewNotes);
    console.log('--- End Preview ---\n');
    console.log(`✅ Dry run passed. ${tagName} is ready.`);
    process.exit(0);
  }

  archivePreviousReleases();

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

  const pubspecPath = path.join(rootDir, 'mobile-flutter', 'pubspec.yaml');
  if (fs.existsSync(pubspecPath)) {
    const [maj, min, pat] = targetVersion.split('.').map(n => parseInt(n, 10) || 0);
    const versionCode = maj * 1000000 + min * 1000 + pat;
    const pubspecRaw = fs.readFileSync(pubspecPath, 'utf8');
    fs.writeFileSync(
      pubspecPath,
      pubspecRaw.replace(/^version:\s*[^\r\n]+/m, `version: ${targetVersion}+${versionCode}`),
      'utf8'
    );
  }

  fs.writeFileSync(path.join(rootDir, 'RELEASE_NOTES.md'), previewNotes, 'utf8');

  run('git add -A');
  run(`git commit -m "chore(release): ${tagName}"`);
  run(`git tag -a ${tagName} -m "Release ${tagName}"`);
  run('git push origin main');
  run(`git push origin ${tagName}`);

  console.log('\n======================================================');
  console.log(`🎉 Release ${tagName} started on GitHub!`);
  console.log('======================================================');
  console.log('\nFiles being built automatically for Windows & Android:');
  console.log(`  1. D-Deck-Setup-${targetVersion}.exe`);
  console.log(`  2. D-Deck-Portable-${targetVersion}.exe`);
  console.log(`  3. D-Deck-Android-${targetVersion}.apk`);
  console.log('\nTrack progress: https://github.com/codeandchaos-studio/D-Deck/actions');
  console.log(`Release page  : https://github.com/codeandchaos-studio/D-Deck/releases/tag/${tagName}\n`);
}

main().catch(err => {
  console.error('Release error:', err);
  process.exit(1);
});
