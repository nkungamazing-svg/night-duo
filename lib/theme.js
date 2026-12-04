'use strict';

/* ธีมสีของแอป: preset + สคริปต์ฉีด CSS variable
 * แยกออกจาก main.js เพื่อให้ทดสอบได้โดยไม่ต้องโหลด Electron */

const THEME_PRESETS = [
  { id: 'violet', label: 'ม่วง (ค่าเริ่มต้น)', accent: '#6d5efc', accentRgb: '109, 94, 252', accent2: '#22d3ee', accent2Rgb: '34, 211, 238', third: '#a05cf5' },
  { id: 'cyan', label: 'ฟ้า', accent: '#22d3ee', accentRgb: '34, 211, 238', accent2: '#6d5efc', accent2Rgb: '109, 94, 252', third: '#7dd3fc' },
  { id: 'emerald', label: 'เขียว', accent: '#3ddc97', accentRgb: '61, 220, 151', accent2: '#22d3ee', accent2Rgb: '34, 211, 238', third: '#34d399' },
  { id: 'rose', label: 'ชมพู', accent: '#ff5d93', accentRgb: '255, 93, 147', accent2: '#a78bfa', accent2Rgb: '167, 139, 250', third: '#fb7185' },
  { id: 'amber', label: 'ส้ม', accent: '#ffb020', accentRgb: '255, 176, 32', accent2: '#ff7a3c', accent2Rgb: '255, 122, 60', third: '#f59e0b' }
];

const DEFAULT_THEME = 'violet';

function isThemeName(name) {
  return THEME_PRESETS.some((preset) => preset.id === name);
}

function resolveTheme(name) {
  return THEME_PRESETS.find((item) => item.id === name) || THEME_PRESETS[0];
}

// ฉีดเป็น CSS variable ที่ทุกหน้าต่าง/วิวของแอปอ่านได้
function themeScript(name) {
  const preset = resolveTheme(name);
  return [
    `document.documentElement.dataset.theme = ${JSON.stringify(preset.id)};`,
    `document.documentElement.style.setProperty('--accent', ${JSON.stringify(preset.accent)});`,
    `document.documentElement.style.setProperty('--accent-rgb', ${JSON.stringify(preset.accentRgb)});`,
    `document.documentElement.style.setProperty('--accent-2', ${JSON.stringify(preset.accent2)});`,
    `document.documentElement.style.setProperty('--accent-2-rgb', ${JSON.stringify(preset.accent2Rgb)});`,
    `document.documentElement.style.setProperty('--accent-3', ${JSON.stringify(preset.third)});`,
    `document.documentElement.style.setProperty('--gold', ${JSON.stringify(preset.accent)});`,
    `document.documentElement.style.setProperty('--gold-rgb', ${JSON.stringify(preset.accentRgb)});`
  ].join('');
}

module.exports = { THEME_PRESETS, DEFAULT_THEME, isThemeName, resolveTheme, themeScript };
