'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'game-preload.js'), 'utf8');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n')
  .replace(/\r\n/g, '\n');

const source = readFarmSource();

// every dock rule lives between this marker and </style>; if a whole-block
// rewrite drops them again these asserts fail instead of the panel breaking silently
function dockCss() {
  const start = source.indexOf(':host(.dock-apart) details { width: min');
  assert.ok(start >= 0, 'dock block marker missing');
  const end = source.indexOf('</style>', start);
  assert.ok(end > start, 'dock block must end at </style>');
  return source.slice(start, end);
}

test('dock-apart: open panel docks to its side full height, closed keeps the floating button', () => {
  assert.match(source, /function applyDockApart\(open\) \{/);
  assert.match(source, /panel\.classList\.toggle\('dock-apart', open\)/);
  assert.match(source, /panel\.classList\.toggle\('dock-right', side === 'right'\)/);
  assert.match(source, /panel\.style\.top = '0px'/);
  assert.match(source, /side === 'left' \? '0px' : Math\.max\(0, window\.innerWidth - width\) \+ 'px'/);
  assert.match(source, /--nc-panel-max', window\.innerHeight \+ 'px'/);
  assert.match(source, /:host\(\.dock-apart\) details\[open\] \.settings \{ height: 100vh; max-height: 100vh; \}/);
  assert.match(source, /:host\(\.dock-apart\) details:not\(\[open\]\) \.settings \{ display: none !important; \}/);
});

test('dock-apart: toggling open drives it, dragging and edge-dock leave it', () => {
  assert.match(source, /applyDockApart\(disclosure\.open\);/);
  assert.match(source, /panel\.classList\.remove\('dock-left', 'dock-right', 'dock-apart'\);/);
  assert.match(source, /function applyDockPosition\(side\) \{\s*panel\.classList\.remove\('dock-apart'\);/);
  assert.match(source, /if \(panel\.classList\.contains\('dock-apart'\) && disclosure\.open\) \{\s*applyDockApart\(true\);/);
});

test('dock-apart full height: no floating icon, panel flush top and bottom', () => {
  assert.match(source, /:host\(\.dock-apart\) details summary \{ display: none !important; \}/);
  assert.match(source, /:host\(\.dock-apart\) details \{ width: min\(420px, calc\(100vw - 12px\)\); height: 100vh; \}/);
  assert.match(source, /:host\(\.dock-apart\) details \.settings \{ width: 420px; max-width: calc\(100vw - 12px\);\s*height: 100vh; max-height: 100vh; margin-top: 0; border-radius: 0;/);
  assert.match(source, /panel\.style\.top = '0px'/);
  assert.match(source, /panel\.style\.left = side === 'left' \? '0px' : Math\.max\(0, window\.innerWidth - width\) \+ 'px'/);
  assert.match(source, /panel\.style\.setProperty\('--nc-panel-max', window\.innerHeight \+ 'px'\)/);
});

test('dock-apart slide: hidden slides out with animation, 18px tab reopens', () => {
  assert.match(source, /let panelDockHidden = false;/);
  assert.match(source, /function setDockHidden\(hidden\) \{/);
  assert.match(source, /panel\.classList\.toggle\('dock-hidden', panelDockHidden\)/);
  const dock = dockCss();
  assert.match(dock, /\.dock-right\.dock-hidden\) details \{ transform: translateX\(calc\(100% - 18px\)\); \}/);
  assert.match(dock, /\.dock-left\.dock-hidden\) details \{ transform: translateX\(calc\(-100% \+ 18px\)\); \}/);
  // timing may change; the slide must keep a transform transition
  assert.match(dock, /transition: transform [^}]*cubic-bezier/);
  assert.match(source, /data-dock-tab/);
  assert.match(source, /setDockHidden\(!panelDockHidden\)/);
  assert.match(source, /panel\.classList\.contains\('dock-apart'\)\) \{ setDockHidden\(true\); return; \}/);
  assert.match(dock, /dock-right:not\(\.dock-hidden\)\) \.dock-tab::before \{ content: '›'; \}/);
  assert.match(dock, /dock-right\.dock-hidden\) \.dock-tab::before \{ content: '‹'; \}/);
  assert.match(dock, /dock-left:not\(\.dock-hidden\)\) \.dock-tab::before \{ content: '‹'; \}/);
  assert.match(dock, /dock-left\.dock-hidden\) \.dock-tab::before \{ content: '›'; \}/);
});
test('dock-apart tab: hangs outside the open panel edge, stays in the strip when hidden', () => {
  const dock = dockCss();
  assert.match(dock, /\.dock-right\) \.dock-tab \{ left: -10px;/);
  assert.match(dock, /\.dock-right\.dock-hidden\) \.dock-tab \{ left: 0; \}/);
  assert.match(dock, /\.dock-left\) \.dock-tab \{ right: -10px;/);
  assert.match(dock, /\.dock-left\.dock-hidden\) \.dock-tab \{ right: 0; \}/);
});
test('dock-apart tab: small gold button with a dark arrow, not a dark strip', () => {
  const dock = dockCss();
  assert.match(dock, /width: 18px; height: 60px/);
  assert.match(dock, /border: 1px solid #ffd184;\s*background: #ffd184; color: #1a1206; font-size: 18px; font-weight: 700/);
  assert.match(dock, /\.dock-tab:hover \{ background: #ffdfa0; \}/);
  assert.match(dock, /\.dock-tab:focus-visible \{ outline: 2px solid #ffd184/);
});
test('dock-apart mouse: panel box is 420px wide and clicks pass through outside it', () => {
  const dock = dockCss();
  assert.match(dock, /\.dock-right\) details \{ align-items: stretch; width: 420px; max-width: calc\(100vw - 12px\); pointer-events: none; \}/);
  assert.match(dock, /:host\(\.dock-apart\) \{ pointer-events: none; \}/);
  assert.match(dock, /\.dock-right\) details > \* \{ pointer-events: auto; \}/);
  assert.match(dock, /\.dock-left\) details \{ align-items: stretch; width: 420px; max-width: calc\(100vw - 12px\); pointer-events: none; \}/);
  assert.match(dock, /\.dock-left\) details > \* \{ pointer-events: auto; \}/);
});
test('dock-apart half-screen: panel overlays the game, no shrink plumbing remains', () => {
  assert.doesNotMatch(source, /__ncPanelDock/);
  assert.doesNotMatch(source, /syncPanelDockLayout/);
  assert.doesNotMatch(source, /panelGameStyle/);
  assert.doesNotMatch(source, /const gw = Math\.max\(320, w - 420\);/);
  assert.doesNotMatch(source, /document\.documentElement\.style\.setProperty\('--u'/);
  assert.doesNotMatch(mainSrc, /panel:dock/);
  assert.doesNotMatch(mainSrc, /panelDockState/);
  assert.doesNotMatch(preloadSrc, /__ncPanelDock/);
  assert.match(mainSrc, /width: rect\.width,/);
});
test('dock-apart: saved panel position names and bridge stay unchanged', () => {
  assert.match(source, /panelLeft: Number\.parseFloat\(panel\.style\.left\)/);
  assert.match(source, /panelTop: Number\.parseFloat\(panel\.style\.top\)/);
  assert.match(source, /positionPanel\(preferences\.panelLeft, preferences\.panelTop\)/);
});
test('dock-apart side: default left, saved choice wins, header button flips it', () => {
  assert.match(source, /let panelSide = preferences\.panelSide === 'right' \? 'right' : 'left';/);
  // validated once at load; applyDockApart uses it directly
  assert.match(source, /const side = panelSide;/);
  assert.match(source, /data-panel-side title="ย้ายแผงไปด้านขวา" aria-label="ย้ายแผงไปด้านขวา">⇥<\/button>/);
  assert.match(source, /panelSide,\s*panelLeft:/);
  assert.match(source, /data-panel-side/);
  assert.match(source, /panelSide = panelSide === 'left' \? 'right' : 'left';\s*saveSettings\(\);/);
  assert.match(source, /panelSideButton\.title = atRight \? 'ย้ายแผงไปด้านซ้าย' : 'ย้ายแผงไปด้านขวา';/);
  assert.doesNotMatch(source, /panel\.classList\.add\('dock-right'\)/);
});
