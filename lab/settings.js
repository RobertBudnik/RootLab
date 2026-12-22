'use strict';
// App settings in one JSON file.
const fs = require('fs');
const path = require('path');

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const VALID = { lang: ['pl', 'en'], theme: ['system', 'light', 'dark'], sessionHours: [1, 2, 4], termFont: range(10, 24), textScale: [100, 115, 130], contrast: [false, true], reminder: [0, 19, 20, 21], ranking: [true, false], labDownload: [false, true] };

class Settings {
  constructor(dir, locale = 'pl') {
    this.file = path.join(dir, 'settings.json');
    this.data = { lang: locale.startsWith('pl') ? 'pl' : 'en', theme: 'system', sessionHours: 2, termFont: 13, textScale: 100, contrast: false, reminder: 20, ranking: true, labDownload: false };
    try { this.apply(JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch { /* no file: default values */ }
  }

  apply(patch) {
    for (const [key, allowed] of Object.entries(VALID)) if (allowed.includes(patch?.[key])) this.data[key] = patch[key];
  }

  set(patch) {
    this.apply(patch);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data));
    return this.data;
  }
}

module.exports = { Settings };
