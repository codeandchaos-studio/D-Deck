import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(__dirname, 'assets');
const tmpDir = path.join(__dirname, '.tmp-slides');

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('Headless Chrome or Microsoft Edge binary not found on this machine.');
}

const iconDataUri =
  'data:image/png;base64,' +
  fs.readFileSync(path.join(rootDir, 'public', 'icon.png')).toString('base64');

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1920px;
    height: 1080px;
    overflow: hidden;
    background: #0C0D11;
    color: #E6E6E6;
    font-family: "Segoe UI Variable", "Segoe UI", "Inter", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .slide {
    position: relative;
    width: 1920px;
    height: 1080px;
    background:
      radial-gradient(960px 620px at 14% 12%, rgba(100, 149, 237, 0.14), transparent 70%),
      radial-gradient(840px 560px at 86% 24%, rgba(248, 198, 47, 0.10), transparent 70%),
      radial-gradient(760px 480px at 56% 78%, rgba(0, 196, 128, 0.08), transparent 70%),
      linear-gradient(155deg, #0D0E13 0%, #131314 55%, #0A0B0E 100%);
    padding: 58px 82px;
    overflow: hidden;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.12) 100%);
    pointer-events: none;
  }
  /* Top two-thirds safe workspace container (y: 58px..720px = 662px height) */
  .safe-stage {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 662px;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 8px 18px 8px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.12);
    font-size: 16px;
    font-weight: 600;
    color: #F7F7F6;
    letter-spacing: 0.01em;
  }
  .brand-pill img {
    width: 30px;
    height: 30px;
    border-radius: 8px;
  }
  .badge-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #00C480;
    box-shadow: 0 0 12px #00C480;
  }
  .mono {
    font-family: "Cascadia Code", "JetBrains Mono", "Consolas", monospace;
  }
  .headline {
    font-size: 68px;
    line-height: 1.04;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: #FFFFFF;
  }
  .subhead {
    font-size: 24px;
    line-height: 1.45;
    color: #A8B1C2;
    font-weight: 400;
  }
  .accent-ray { color: #F8C62F; }
  .accent-blue { color: #6495ED; }
  .accent-green { color: #00C480; }
  .accent-pink { color: #FF4081; }

  .win-frame {
    background: #131314;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 20px;
    box-shadow:
      0 42px 96px rgba(0, 0, 0, 0.72),
      0 0 0 1px rgba(255, 255, 255, 0.04) inset;
    overflow: hidden;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 600;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #E6E6E6;
  }
`;

function wrapDoc(bodyHtml, extraCss = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    ${BASE_CSS}
    ${extraCss}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

// Shared realistic D-Deck App Window component HTML
function renderMainAppMock(opts = {}) {
  const showDetail = opts.showDetail !== false;
  return `
    <div class="win-frame" style="display:flex; height:100%; width:100%; background:#131314; color:#E6E6E6;">
      <!-- Left Sidebar -->
      <div style="width:225px; background:#0E0E10; border-right:1px solid rgba(255,255,255,0.10); padding:16px 12px; display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; align-items:center; justify-content:space-between; padding:4px 8px 14px;">
            <div style="display:flex; align-items:center; gap:9px; font-weight:700; font-size:15px;">
              <img src="${iconDataUri}" style="width:24px; height:24px; border-radius:6px;" />
              <span>D-Deck</span>
            </div>
            <span class="mono" style="font-size:11px; padding:2px 7px; border-radius:6px; background:rgba(255,255,255,0.06); color:#9CA3AF;">v3.2.0</span>
          </div>

          <div style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1); border-radius:9px; padding:7px 10px; font-size:12px; color:#8C95A6; margin-bottom:14px;">
            Search tasks...
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border-radius:9px; background:rgba(100,149,237,0.22); color:#FFF; font-size:13px; font-weight:600; margin-bottom:4px;">
            <span style="display:flex; align-items:center; gap:9px;"><span style="color:#6495ED;">&#9728;</span> Today</span>
            <span class="mono" style="font-size:11px;">4</span>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border-radius:9px; color:#A3A3AA; font-size:13px; margin-bottom:10px;">
            <span style="display:flex; align-items:center; gap:9px;"><span style="color:#29A1AA;">&#9635;</span> Inbox</span>
            <span class="mono" style="font-size:11px;">3</span>
          </div>

          <div style="border-top:1px solid rgba(255,255,255,0.08); margin:8px 0 10px;"></div>
          ${[
            ['Planner', '#6495ED'],
            ['Schedule', '#29A1AA'],
            ['Boards', '#FF4081'],
            ['Reminders', '#F8C62F'],
            ['Notes', '#A05DB1'],
          ]
            .map(
              ([lbl, col]) => `
            <div style="display:flex; align-items:center; gap:9px; padding:7px 10px; color:#B0B3BC; font-size:13px;">
              <span style="width:8px; height:8px; border-radius:99px; background:${col};"></span>
              <span>${lbl}</span>
            </div>`
            )
            .join('')}

          <div style="border-top:1px solid rgba(255,255,255,0.08); margin:10px 0;"></div>
          <div style="font-size:10px; letter-spacing:0.08em; color:#777B86; font-weight:700; padding:0 10px 6px;">PROJECTS</div>
          ${[
            ['Windows Release', '#29A1AA', '3'],
            ['Study Sprint', '#F59E0B', '2'],
            ['Weekend Movies', '#00C480', '8'],
          ]
            .map(
              ([lbl, col, cnt]) => `
            <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; color:#B0B3BC; font-size:12.5px;">
              <span style="display:flex; align-items:center; gap:8px;"><span style="width:7px; height:7px; border-radius:99px; background:${col};"></span>${lbl}</span>
              <span class="mono" style="font-size:11px; color:#7C818E;">${cnt}</span>
            </div>`
            )
            .join('')}
        </div>

        <div style="background:#6495ED; color:#FFF; text-align:center; padding:8px; border-radius:9px; font-size:12.5px; font-weight:700;">
          Desktop Widget
        </div>
      </div>

      <!-- Center Main Workspace -->
      <div style="flex:1; display:flex; flex-direction:column; min-width:0;">
        <!-- Top Header Playbar -->
        <div style="height:48px; background:#0E0E10; border-bottom:1px solid rgba(255,255,255,0.10); padding:0 20px; display:flex; align-items:center; justify-content:space-between;">
          <div style="font-size:16px; font-weight:700;">Today</div>
          <div style="display:flex; align-items:center; gap:8px; padding:5px 14px; border-radius:999px; background:rgba(255,64,129,0.16); border:1px solid #FF4081; font-size:12px;">
            <span style="width:7px; height:7px; border-radius:99px; background:#FF4081;"></span>
            <span style="font-weight:600;">Ship D-Deck v3.2.0 Store Package</span>
            <span class="mono" style="color:#FF4081; font-weight:700;">18m</span>
          </div>
          <div style="display:flex; align-items:center; gap:10px; font-size:12px;">
            <span style="padding:4px 10px; border-radius:8px; background:rgba(255,64,129,0.22); color:#FF4081; font-weight:700;">&#9646;&#9646; Pause</span>
            <span style="padding:4px 10px; border-radius:8px; background:rgba(100,149,237,0.20); color:#6495ED; font-weight:700;">Finish Day</span>
          </div>
        </div>

        <!-- Body Split -->
        <div style="flex:1; display:flex; min-height:0;">
          <div style="flex:1; padding:18px 24px;">
            <!-- Add Task Bar -->
            <div style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); border-radius:11px; padding:10px 14px; font-size:13px; color:#8E96A4; margin-bottom:14px; display:flex; justify-content:space-between;">
              <span>+ Add to Today... (@tomorrow 3pm ~30m #release)</span>
              <span class="mono" style="color:#6495ED;">Enter</span>
            </div>

            <!-- Task Rows -->
            ${[
              {
                title: 'Ship D-Deck v3.2.0 Store Package',
                meta: 'Windows Release · 3/4 subtasks · #launch',
                time: '18m / 45m',
                due: 'Today 16:30',
                active: true,
              },
              {
                title: 'Review Rust tray idle memory metrics',
                meta: 'Windows Release · 2/2 subtasks · #perf',
                time: '12m / 30m',
                due: 'Today 18:00',
                active: false,
              },
              {
                title: 'Record Desktop Widget auto-hide clip',
                meta: 'Study Sprint · #media',
                time: '0m / 25m',
                due: '',
                active: false,
              },
              {
                title: 'Verify custom WAV alert playback',
                meta: 'Windows Release · 1/2 subtasks',
                time: '5m / 15m',
                due: 'Today 19:15',
                active: false,
              },
            ]
              .map(
                (t) => `
              <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:${
                t.active ? 'rgba(255,64,129,0.12)' : 'rgba(36,36,36,0.72)'
              }; border-bottom:1px solid rgba(255,255,255,0.09); border-left:3px solid ${
                  t.active ? '#FF4081' : 'transparent'
                };">
                <div style="display:flex; align-items:center; gap:12px; min-width:0;">
                  <div style="width:18px; height:18px; border-radius:99px; border:1.5px solid #9AA0AA; flex-shrink:0;"></div>
                  <div>
                    <div style="font-size:13.5px; font-weight:600; color:#F2F2F5;">${t.title}</div>
                    <div style="font-size:11px; color:#8D93A0; margin-top:2px;">${t.meta}</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                  ${
                    t.due
                      ? `<span style="font-size:11px; padding:3px 8px; border-radius:6px; background:rgba(248,198,47,0.14); color:#F8C62F; font-weight:600;">${t.due}</span>`
                      : ''
                  }
                  <span class="mono" style="font-size:11px; padding:3px 8px; border-radius:6px; background:rgba(255,255,255,0.06); color:${
                    t.active ? '#FF4081' : '#A6ACB8'
                  };">${t.time}</span>
                </div>
              </div>`
              )
              .join('')}

            <!-- Completed Divider -->
            <div style="margin-top:16px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1); display:flex; justify-content:space-between; font-size:12px; color:#8E96A4;">
              <span>&#9662; Done (3)</span>
              <span style="color:#FB7185;">Clear Done</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px; padding:9px 14px; opacity:0.55; border-bottom:1px solid rgba(255,255,255,0.06); font-size:13px;">
              <span style="width:17px; height:17px; border-radius:99px; background:#4CAF50; color:#FFF; display:inline-flex; align-items:center; justify-content:center; font-size:11px;">&#10003;</span>
              <span style="text-decoration:line-through;">Bundle local JSON snapshot backup</span>
            </div>
          </div>

          ${
            showDetail
              ? `
          <!-- Slide-Over Detail Panel -->
          <div style="width:270px; background:#0E0E10; border-left:1px solid rgba(255,255,255,0.10); padding:16px; font-size:12px; display:flex; flex-direction:column; gap:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; color:#8D93A0; font-weight:700; font-size:10.5px; letter-spacing:0.08em;">
              <span>TASK DETAILS</span>
              <span style="color:#6495ED; background:rgba(100,149,237,0.18); padding:3px 8px; border-radius:6px;">Today</span>
            </div>
            <div style="font-size:14px; font-weight:700; color:#FFF; padding:8px 10px; border-radius:8px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1);">
              Ship D-Deck v3.2.0 Store Package
            </div>
            <div style="padding:10px; border-radius:10px; background:rgba(36,36,36,0.75); border:1px solid rgba(255,255,255,0.08);">
              <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                <span style="color:#9BA1AD;">Time / Estimate</span>
                <span class="mono" style="color:#6495ED; font-weight:700;">18m / 45m</span>
              </div>
              <div style="display:flex; gap:6px;">
                ${['15m', '30m', '45m', '1h']
                  .map(
                    (b, i) =>
                      `<span style="padding:3px 8px; border-radius:6px; font-size:11px; background:${
                        i === 2 ? '#6495ED' : 'rgba(255,255,255,0.06)'
                      }; color:#FFF;">${b}</span>`
                  )
                  .join('')}
              </div>
            </div>
            <div style="space-y:6px;">
              <div style="font-size:10px; font-weight:700; color:#8D93A0; letter-spacing:0.08em; margin-bottom:6px;">SUBTASKS (3/4)</div>
              ${[
                ['Verify listing copy', true],
                ['Render 1920x1080 slides', true],
                ['Check icon dimensions', true],
                ['Upload package assets', false],
              ]
                .map(
                  ([lbl, ok]) => `
                <div style="display:flex; align-items:center; gap:8px; padding:5px 8px; margin-bottom:4px; border-radius:6px; background:rgba(255,255,255,0.04);">
                  <span style="width:14px; height:14px; border-radius:99px; background:${
                    ok ? '#4CAF50' : 'transparent'
                  }; border:1px solid ${ok ? '#4CAF50' : '#777'}; color:#FFF; font-size:9px; display:inline-flex; align-items:center; justify-content:center;">${
                    ok ? '&#10003;' : ''
                  }</span>
                  <span style="${ok ? 'text-decoration:line-through; opacity:0.55;' : ''}">${lbl}</span>
                </div>`
                )
                .join('')}
            </div>
          </div>`
              : ''
          }
        </div>
      </div>
    </div>
  `;
}

const SLIDES = [
  {
    name: 'hero-banner-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:grid; grid-template-columns:760px 1fr; gap:54px; align-items:center;">
          <div style="display:flex; flex-direction:column; gap:24px; align-items:flex-start;">
            <div class="brand-pill">
              <img src="${iconDataUri}" />
              <span>D-Deck for Windows · CODE &amp; CHAOS</span>
              <span class="badge-dot"></span>
              <span class="mono" style="color:#00C480;">v3.2.0</span>
            </div>
            <h1 class="headline" style="font-size:74px;">
              Your Desktop<br/>
              <span class="accent-ray">Task Command</span><br/>
              Center
            </h1>
            <p class="subhead" style="max-width:650px;">
              Floating desktop widget, daily planner, focus timers, and persistent audio reminders built natively in Rust. Zero cloud accounts, zero telemetry.
            </p>
            <div style="display:flex; flex-wrap:wrap; gap:12px; margin-top:4px;">
              <span class="chip"><span style="color:#6495ED;">&#9679;</span> Today &amp; Planner</span>
              <span class="chip"><span style="color:#F8C62F;">&#9679;</span> Auto-Hide HUD</span>
              <span class="chip"><span style="color:#00C480;">&#9679;</span> 100% Offline JSON</span>
            </div>
          </div>
          <div style="height:600px; transform:perspective(1600px) rotateY(-6deg) rotateX(2deg);">
            ${renderMainAppMock({ showDetail: true })}
          </div>
        </div>
      </div>`
    ),
  },
  {
    name: '01-hero-reveal-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:grid; grid-template-columns:680px 1fr; gap:48px; align-items:center;">
          <div style="display:flex; flex-direction:column; gap:22px; align-items:flex-start;">
            <div class="brand-pill">
              <img src="${iconDataUri}" />
              <span>D-DECK</span>
              <span style="color:#9BA1AD;">by CODE &amp; CHAOS</span>
            </div>
            <h1 class="headline">
              Plan Fast.<br/>
              <span class="accent-blue">Focus Deep.</span>
            </h1>
            <p class="subhead">
              Keep every checklist, daily schedule, subtask, and focus session in one fast offline Windows workspace without browser bloat.
            </p>
            <div style="display:flex; gap:12px; margin-top:6px;">
              <div style="padding:12px 18px; border-radius:12px; background:rgba(100,149,237,0.14); border:1px solid rgba(100,149,237,0.4);">
                <div class="mono" style="font-size:20px; font-weight:800; color:#6495ED;">20+</div>
                <div style="font-size:13px; color:#CBD5E1;">Curated Themes</div>
              </div>
              <div style="padding:12px 18px; border-radius:12px; background:rgba(0,196,128,0.12); border:1px solid rgba(0,196,128,0.35);">
                <div class="mono" style="font-size:20px; font-weight:800; color:#00C480;">3-Stage</div>
                <div style="font-size:13px; color:#CBD5E1;">Audio Alerts</div>
              </div>
              <div style="padding:12px 18px; border-radius:12px; background:rgba(248,198,47,0.12); border:1px solid rgba(248,198,47,0.35);">
                <div class="mono" style="font-size:20px; font-weight:800; color:#F8C62F;">100%</div>
                <div style="font-size:13px; color:#CBD5E1;">Offline JSON</div>
              </div>
            </div>
          </div>

          <div style="height:610px; transform:perspective(1700px) rotateY(-5deg);">
            ${renderMainAppMock({ showDetail: true })}
          </div>
        </div>
      </div>`
    ),
  },
  {
    name: '02-signature-widget-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:flex; flex-direction:column; gap:28px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end;">
            <div>
              <div class="brand-pill" style="margin-bottom:14px;">
                <img src="${iconDataUri}" />
                <span>SIGNATURE DESKTOP HUD</span>
              </div>
              <h1 class="headline" style="font-size:58px;">
                Compact Widget &amp; <span class="accent-ray">Persistent Alerts</span>
              </h1>
            </div>
            <p class="subhead" style="max-width:560px; font-size:20px; text-align:right;">
              Stays out of Alt+Tab, hides automatically when browsers or editors open, and chimes until done.
            </p>
          </div>

          <!-- Center Stage Diagram with Real Widget Card + Notification Toast + Callouts -->
          <div style="flex:1; display:grid; grid-template-columns:1fr 480px 1fr; gap:36px; align-items:center;">
            <!-- Left Pointer Callouts -->
            <div style="display:flex; flex-direction:column; gap:22px;">
              <div style="padding:20px 22px; border-radius:16px; background:rgba(255,255,255,0.04); border:1px solid rgba(100,149,237,0.38);">
                <div class="mono" style="font-size:13px; color:#6495ED; font-weight:700; margin-bottom:6px;">CTRL + SHIFT + D</div>
                <div style="font-size:20px; font-weight:700; color:#FFF; margin-bottom:4px;">Instant Peek Over Any App</div>
                <div style="font-size:15px; color:#9BA3B4;">Summon the compact HUD above Chrome, VS Code, or games anytime, then tuck back to tray.</div>
              </div>
              <div style="padding:20px 22px; border-radius:16px; background:rgba(255,255,255,0.04); border:1px solid rgba(0,196,128,0.38);">
                <div class="mono" style="font-size:13px; color:#00C480; font-weight:700; margin-bottom:6px;">SMART SYNTAX</div>
                <div style="font-size:20px; font-weight:700; color:#FFF; margin-bottom:4px;">Quick-Type Scheduling</div>
                <div style="font-size:15px; color:#9BA3B4;">Type <span class="mono" style="color:#F8C62F;">@tomorrow 3pm ~30m #dev</span> or save plain checklist items with zero dates.</div>
              </div>
            </div>

            <!-- Real Compact Widget Visual -->
            <div class="win-frame" style="background:rgba(19,19,20,0.94); border:1px solid rgba(255,255,255,0.20); padding:0; box-shadow:0 36px 80px rgba(0,0,0,0.75);">
              <div style="background:rgba(14,14,16,0.95); padding:13px 16px; border-bottom:1px solid rgba(255,255,255,0.10); display:flex; align-items:center; justify-content:space-between;">
                <div style="display:flex; align-items:center; gap:9px; font-weight:700; font-size:14px;">
                  <img src="${iconDataUri}" style="width:20px; height:20px; border-radius:5px;" />
                  <span>&#9728; Today (4) &#9662;</span>
                </div>
                <div style="display:flex; gap:8px; color:#A3A3AA; font-size:13px;">
                  <span style="padding:2px 8px; border-radius:6px; background:#6495ED; color:#FFF; font-weight:700; font-size:11px;">4</span>
                  <span>&#128204;</span>
                  <span>&#9974;</span>
                  <span>&#10005;</span>
                </div>
              </div>
              <div style="padding:14px; display:flex; flex-direction:column; gap:10px;">
                <div style="padding:10px 12px; border-radius:9px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#9AA0AA; font-size:13px;">
                  + Add item, press Enter...
                </div>
                ${[
                  ['Ship v3.2 Release Package', '16:30', true],
                  ['Review Windows installer icon', '18:00', false],
                  ['Update website release card', '', false],
                ]
                  .map(
                    ([txt, tm, pinned]) => `
                  <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 12px; border-radius:9px; background:rgba(255,255,255,0.045); border:1px solid ${
                    pinned ? '#6495ED' : 'rgba(255,255,255,0.10)'
                  };">
                    <div style="display:flex; align-items:center; gap:9px; font-size:13px; font-weight:500;">
                      <span style="width:15px; height:15px; border-radius:99px; border:1.5px solid #9AA0AA;"></span>
                      <span>${txt}</span>
                    </div>
                    ${tm ? `<span class="mono" style="font-size:11px; color:#F8C62F;">${tm}</span>` : ''}
                  </div>`
                  )
                  .join('')}
                <div style="display:flex; justify-content:space-between; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08); font-size:11.5px; color:#8E96A4;">
                  <span>4 open · Page 1/2</span>
                  <span>&#9664; &#9654;</span>
                </div>
              </div>
            </div>

            <!-- Right Pointer Callouts + Live Persistent Notification Toast -->
            <div style="display:flex; flex-direction:column; gap:22px;">
              <div style="padding:20px 22px; border-radius:16px; background:rgba(255,255,255,0.04); border:1px solid rgba(248,198,47,0.42);">
                <div class="mono" style="font-size:13px; color:#F8C62F; font-weight:700; margin-bottom:6px;">AUTO-HIDE OVER APPS</div>
                <div style="font-size:20px; font-weight:700; color:#FFF; margin-bottom:4px;">Zero Taskbar Clutter</div>
                <div style="font-size:15px; color:#9BA3B4;">Disappears cleanly when full-screen work starts and returns on your Windows desktop without stealing focus.</div>
              </div>

              <!-- Windows Action Toast Card -->
              <div style="padding:18px 20px; border-radius:16px; background:#181920; border:1px solid #F8C62F; box-shadow:0 20px 44px rgba(0,0,0,0.55);">
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
                  <span class="mono" style="font-size:11px; font-weight:700; color:#F8C62F;">3-STAGE REMINDER · ON TIME</span>
                  <span class="mono" style="font-size:11px; color:#8D93A0;">Custom Chime</span>
                </div>
                <div style="font-size:17px; font-weight:700; color:#FFF; margin-bottom:12px;">Ship v3.2 Release Package (16:30)</div>
                <div style="display:flex; gap:10px;">
                  <span style="flex:1; text-align:center; padding:8px; border-radius:9px; background:#00C480; color:#09090B; font-size:13px; font-weight:700;">Mark Done</span>
                  <span style="flex:1; text-align:center; padding:8px; border-radius:9px; background:rgba(255,255,255,0.08); color:#FFF; font-size:13px; font-weight:600;">+10m Snooze</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`
    ),
  },
  {
    name: '03-speed-focus-control-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:flex; flex-direction:column; gap:26px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end;">
            <div>
              <div class="brand-pill" style="margin-bottom:12px;">
                <img src="${iconDataUri}" />
                <span>FOCUS, TIMELINE &amp; CONTROL</span>
              </div>
              <h1 class="headline" style="font-size:56px;">
                Built for Speed &amp; <span class="accent-pink">Focused Execution</span>
              </h1>
            </div>
            <p class="subhead" style="max-width:540px; font-size:20px; text-align:right;">
              Pomodoro timers, daily hour scheduling, global hotkeys, and custom audio alerts in one bento workspace.
            </p>
          </div>

          <!-- 3-Column Bento Grid Inside Top Two-Thirds Safe Zone -->
          <div style="flex:1; display:grid; grid-template-columns:460px 1fr 480px; gap:24px;">
            <!-- Bento Card 1: Focus Mode Clock -->
            <div class="win-frame" style="padding:26px; display:flex; flex-direction:column; align-items:center; justify-content:space-between; background:#15161B;">
              <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:16px; font-weight:700;">Focus Mode</span>
                <div style="display:flex; gap:6px; font-size:11px;">
                  <span style="padding:4px 9px; border-radius:7px; background:#6495ED; color:#FFF; font-weight:700;">Pomodoro</span>
                  <span style="padding:4px 9px; border-radius:7px; background:rgba(255,255,255,0.06); color:#9AA0AA;">Countdown</span>
                  <span style="padding:4px 9px; border-radius:7px; background:rgba(255,255,255,0.06); color:#9AA0AA;">Flowtime</span>
                </div>
              </div>

              <!-- Circular SVG Ring -->
              <div style="position:relative; width:220px; height:220px; display:flex; align-items:center; justify-content:center;">
                <svg width="220" height="220" viewBox="0 0 220 220" style="transform:rotate(-90deg);">
                  <circle cx="110" cy="110" r="92" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="10" />
                  <circle cx="110" cy="110" r="92" fill="none" stroke="#FF4081" stroke-width="10" stroke-linecap="round" stroke-dasharray="578" stroke-dashoffset="145" />
                </svg>
                <div style="position:absolute; text-align:center;">
                  <div class="mono" style="font-size:46px; font-weight:800; color:#FFF;">18:42</div>
                  <div style="font-size:13px; color:#9BA1AD;">Session (25m)</div>
                </div>
              </div>

              <div style="width:100%; display:flex; flex-direction:column; gap:10px; align-items:center;">
                <div style="width:100%; padding:9px 12px; border-radius:10px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.10); font-size:13px; text-align:center; color:#E6E6E6;">
                  Linked: Ship D-Deck v3.2.0
                </div>
                <div style="padding:9px 28px; border-radius:999px; background:#FF4081; color:#FFF; font-size:14px; font-weight:700;">
                  &#9646;&#9646; Pause Focus
                </div>
              </div>
            </div>

            <!-- Bento Card 2: Planner & Daily Schedule Timeline -->
            <div class="win-frame" style="padding:24px; display:flex; flex-direction:column; gap:16px; background:#15161B;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:16px; font-weight:700;">Planner &amp; Schedule Timeline</span>
                <span class="mono" style="font-size:12px; color:#29A1AA;">Daily Slots</span>
              </div>
              <div style="display:flex; flex-direction:column; gap:10px; flex:1;">
                ${[
                  ['09:00', 'Architecture review & Rust check', '#6495ED', '45m'],
                  ['11:00', 'Build Store package assets', '#FF4081', '1h'],
                  ['14:30', 'Custom audio chime verification', '#F8C62F', '30m'],
                  ['17:00', 'Finish Day summary & Tomorrow plan', '#00C480', '15m'],
                ]
                  .map(
                    ([hr, title, col, dur]) => `
                  <div style="display:flex; align-items:center; gap:14px; padding:12px 14px; border-radius:12px; background:rgba(255,255,255,0.04); border-left:4px solid ${col};">
                    <span class="mono" style="font-size:13px; color:#8D93A0; width:48px;">${hr}</span>
                    <span style="font-size:14px; font-weight:600; flex:1; color:#F2F2F5;">${title}</span>
                    <span class="mono" style="font-size:12px; padding:3px 8px; border-radius:6px; background:rgba(255,255,255,0.06); color:${col};">${dur}</span>
                  </div>`
                  )
                  .join('')}
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px;">
                ${[
                  ['To Do', '4', '#6495ED'],
                  ['In Progress', '2', '#FF4081'],
                  ['Done', '7', '#4CAF50'],
                ]
                  .map(
                    ([st, cnt, c]) => `
                  <div style="padding:10px 12px; border-radius:10px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; align-items:center; font-size:13px;">
                    <span style="color:${c}; font-weight:700;">${st}</span>
                    <span class="mono" style="font-weight:700;">${cnt}</span>
                  </div>`
                  )
                  .join('')}
              </div>
            </div>

            <!-- Bento Card 3: Global Shortcuts & Custom Audio -->
            <div style="display:flex; flex-direction:column; gap:20px;">
              <div class="win-frame" style="padding:22px; background:#15161B; flex:1;">
                <div style="font-size:16px; font-weight:700; margin-bottom:14px;">Global Hotkeys</div>
                <div style="display:flex; flex-direction:column; gap:10px;">
                  ${[
                    ['Toggle Desktop HUD', 'Ctrl + Shift + D'],
                    ['Switch Widget / App', 'Ctrl + Shift + E'],
                    ['Quick Capture Task', 'Ctrl + Shift + N'],
                  ]
                    .map(
                      ([lbl, key]) => `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:9px 12px; border-radius:9px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.09); font-size:13px;">
                      <span>${lbl}</span>
                      <span class="mono" style="font-size:11.5px; padding:4px 9px; border-radius:6px; background:rgba(248,198,47,0.16); color:#F8C62F; font-weight:700;">${key}</span>
                    </div>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="win-frame" style="padding:22px; background:#15161B; flex:1;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                  <span style="font-size:16px; font-weight:700;">Custom Audio Chimes</span>
                  <span class="mono" style="font-size:11.5px; color:#00C480; font-weight:700;">MP3 / WAV / OGG</span>
                </div>
                <div style="padding:11px 14px; border-radius:10px; background:rgba(0,196,128,0.12); border:1px solid rgba(0,196,128,0.35); display:flex; justify-content:space-between; align-items:center; font-size:13px; margin-bottom:12px;">
                  <span style="font-weight:600; color:#FFF;">studio-chime-v2.wav</span>
                  <span style="padding:4px 10px; border-radius:6px; background:#00C480; color:#09090B; font-weight:700; font-size:11.5px;">Active</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; color:#9BA1AD;">
                  <span>Quiet Hours: 22:30 - 07:30</span>
                  <span class="mono" style="color:#6495ED;">Vol 90%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`
    ),
  },
  {
    name: '04-themes-multi-mode-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:flex; flex-direction:column; gap:28px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end;">
            <div>
              <div class="brand-pill" style="margin-bottom:12px;">
                <img src="${iconDataUri}" />
                <span>OVER 20 THEMES &amp; MULTI-MODE UI</span>
              </div>
              <h1 class="headline" style="font-size:56px;">
                Tailored to Your <span class="accent-green">Desktop Aesthetic</span>
              </h1>
            </div>
            <p class="subhead" style="max-width:540px; font-size:20px; text-align:right;">
              Switch seamlessly across dark, light, paper, minimal zen, and translucent glass presets.
            </p>
          </div>

          <!-- Palette Grid + Notes Deck Side-by-Side Showcase -->
          <div style="flex:1; display:grid; grid-template-columns:1fr 560px; gap:28px; align-items:stretch;">
            <!-- Real Theme Swatches Using Exact src/themes.ts Colors -->
            <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:18px;">
              ${[
                { name: 'Default Dark', bg: '#131314', card: '#242424', accent: '#6495ED', track: '#FF4081', ink: '#E6E6E6', border: 'rgba(255,255,255,0.14)' },
                { name: 'Default Light', bg: '#F8F8F7', card: '#FFFFFF', accent: '#6495ED', track: '#FF4081', ink: '#2C2C2C', border: 'rgba(0,0,0,0.14)' },
                { name: 'Catppuccin Mocha', bg: '#1E1E2E', card: '#313244', accent: '#CBA6F7', track: '#F38BA8', ink: '#CDD6F4', border: 'rgba(147,153,178,0.28)' },
                { name: 'Dracula', bg: '#282A36', card: '#44475A', accent: '#FF79C6', track: '#50FA7B', ink: '#F8F8F2', border: 'rgba(98,114,164,0.38)' },
                { name: 'Nord Polar', bg: '#2E3440', card: '#3B4252', accent: '#88C0D0', track: '#BF616A', ink: '#ECEFF4', border: 'rgba(136,192,208,0.26)' },
                { name: 'Everforest Light', bg: '#FDF6E3', card: '#F4F0D9', accent: '#29A1AA', track: '#F85552', ink: '#5C6A72', border: '#BDC3AF' },
              ]
                .map(
                  (t) => `
                <div style="background:${t.bg}; color:${t.ink}; border:1px solid ${t.border}; border-radius:18px; padding:20px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:0 18px 36px rgba(0,0,0,0.35);">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:16px; font-weight:700;">${t.name}</span>
                    <span style="width:14px; height:14px; border-radius:99px; background:${t.accent};"></span>
                  </div>
                  <div style="display:flex; flex-direction:column; gap:8px; margin:12px 0;">
                    <div style="background:${t.card}; padding:9px 11px; border-radius:8px; border-left:3px solid ${t.accent}; font-size:12.5px; font-weight:600;">
                      Today Checklist Item
                    </div>
                    <div style="background:${t.card}; padding:9px 11px; border-radius:8px; border-left:3px solid ${t.track}; font-size:12px; opacity:0.88;">
                      Live Timer · 18m
                    </div>
                  </div>
                  <div class="mono" style="font-size:11px; opacity:0.7;">${t.bg} · ${t.accent}</div>
                </div>`
                )
                .join('')}
            </div>

            <!-- Right Panel: Notes Deck & Translucent Glass Slider Preview -->
            <div class="win-frame" style="padding:26px; background:#15161B; display:flex; flex-direction:column; justify-content:space-between;">
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                  <span style="font-size:18px; font-weight:700;">Notes Deck &amp; Translucency</span>
                  <span class="mono" style="font-size:12px; color:#A05DB1;">Synced JSON</span>
                </div>
                <div style="display:flex; flex-direction:column; gap:12px;">
                  ${[
                    ['#dev', 'Rust Tray Footprint Check', 'Destroy WebView2 on tray minimize while keeping 15s native alarm loop live.', '#6495ED', '#202229'],
                    ['#movies', 'Weekend Watchlist', 'Interstellar, Dune: Part Two, Arrival (tick without forced dates).', '#29A1AA', '#1F2426'],
                    ['#audio', 'Notification Setup', 'Test Crystal Bell chime and Quiet Hours after 22:30.', '#FF4081', '#282029'],
                  ]
                    .map(
                      ([tag, title, body, col, bg]) => `
                    <div style="background:${bg}; border:1px solid rgba(255,255,255,0.10); border-left:4px solid ${col}; border-radius:12px; padding:13px 15px;">
                      <span class="mono" style="font-size:10.5px; color:${col}; font-weight:700;">${tag}</span>
                      <div style="font-size:14.5px; font-weight:700; color:#FFF; margin:3px 0;">${title}</div>
                      <div style="font-size:12.5px; color:#A5ACB8;">${body}</div>
                    </div>`
                    )
                    .join('')}
                </div>
              </div>

              <div style="padding-top:14px; border-top:1px solid rgba(255,255,255,0.10); display:flex; justify-content:space-between; align-items:center; font-size:13px;">
                <span style="color:#CBD5E1;">Desktop Glass Opacity &amp; Low-Power Static Mode</span>
                <span class="mono" style="color:#00C480; font-weight:700;">65% - 100%</span>
              </div>
            </div>
          </div>
        </div>
      </div>`
    ),
  },
  {
    name: '05-local-first-spec-1920x1080.png',
    html: wrapDoc(
      `
      <div class="slide">
        <div class="grid-overlay"></div>
        <div class="safe-stage" style="display:flex; flex-direction:column; gap:28px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end;">
            <div>
              <div class="brand-pill" style="margin-bottom:12px;">
                <img src="${iconDataUri}" />
                <span>ARCHITECTURE &amp; PRIVACY GUARANTEE</span>
              </div>
              <h1 class="headline" style="font-size:56px;">
                100% Offline. <span class="accent-ray">$0.00 Free Forever.</span>
              </h1>
            </div>
            <p class="subhead" style="max-width:540px; font-size:20px; text-align:right;">
              Built in Rust and Tauri v2 with zero accounts, zero tracking, and open MIT licensing.
            </p>
          </div>

          <!-- 4 Architectural Spec Cards inside Top Two-Thirds Safe Zone -->
          <div style="flex:1; display:grid; grid-template-columns:repeat(4, 1fr); gap:22px;">
            ${[
              {
                badge: 'PURE RUST ENGINE',
                color: '#F8C62F',
                metric: '~5-8 MB',
                title: 'Idle Tray Memory',
                desc: 'Releases background WebView2 processes when tucked in tray while Rust keeps reminders and shortcuts live.',
                foot: 'Tauri v2 + Win32 Loop',
              },
              {
                badge: 'LOCAL PERSISTENCE',
                color: '#00C480',
                metric: '6 Backups',
                title: 'Readable JSON Data',
                desc: 'Saves tasks, notes, and custom audio paths in local d-deck-data.json with 6 automatic snapshots.',
                foot: '1-Click Export / Import',
              },
              {
                badge: 'ZERO CLOUD LOCK-IN',
                color: '#6495ED',
                metric: 'Zero',
                title: 'Accounts or Telemetry',
                desc: 'No mandatory sign-in, no external servers, no usage analytics, and no internet connection required.',
                foot: 'Full Device Ownership',
              },
              {
                badge: 'MIT OPEN SOURCE',
                color: '#FF4081',
                metric: '$0.00',
                title: 'Free Forever',
                desc: 'All themes, Focus Mode timers, Kanban boards, Desktop Widget, and updates included free for everyone.',
                foot: 'CODE & CHAOS · 2026',
              },
            ]
              .map(
                (card) => `
              <div class="win-frame" style="padding:26px; background:#15161B; display:flex; flex-direction:column; justify-content:space-between; border-top:4px solid ${card.color};">
                <div>
                  <div class="mono" style="font-size:12px; font-weight:700; color:${card.color}; letter-spacing:0.06em; margin-bottom:16px;">${card.badge}</div>
                  <div class="mono" style="font-size:46px; font-weight:800; color:#FFF; margin-bottom:8px;">${card.metric}</div>
                  <div style="font-size:21px; font-weight:700; color:#F2F2F5; margin-bottom:10px;">${card.title}</div>
                  <p style="font-size:15px; line-height:1.5; color:#9BA1AD;">${card.desc}</p>
                </div>
                <div class="mono" style="padding-top:14px; border-top:1px solid rgba(255,255,255,0.09); font-size:12px; color:#CBD5E1;">
                  ${card.foot}
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>`
    ),
  },
];

const browser = findBrowser();
console.log(`Rendering ${SLIDES.length} promotional assets with ${browser}...`);

for (const slide of SLIDES) {
  const htmlPath = path.join(tmpDir, slide.name.replace(/\.png$/, '.html'));
  const outPng = path.join(assetsDir, slide.name);
  fs.writeFileSync(htmlPath, slide.html, 'utf8');

  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1920,1080',
      `--screenshot=${outPng}`,
      fileUrl,
    ],
    { stdio: 'pipe' }
  );
  console.log(`  Rendered ${slide.name}`);
}

console.log('Done rendering 1920x1080 slides.');
